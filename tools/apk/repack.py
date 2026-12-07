"""Refresh the web app inside an existing Capacitor debug APK and re-sign it (APK Signature Scheme v2).

usage: python3 -I repack.py <original.apk> <www dir> <debug.keystore> <out.apk> [old version] [new version]

How it works, and why it is conservative:
  * Every original ZIP entry stays byte-for-byte where it was (so resources.arsc and every other stored
    entry keeps its alignment). Changed or new files under assets/public/ are appended after them, and a new
    central directory points at the new copies. The old copies remain as unreferenced bytes.
  * The binary AndroidManifest's versionName is patched in place of the same-length old string.
  * The result is signed with the given PKCS#12 debug keystore, v2 scheme, RSA PKCS#1 v1.5 + SHA-256.
  * verify() is an independent reader of the signature. Run it on the ORIGINAL apk first: if it accepts a
    Gradle-built APK, it understands the format, and its verdict on the new one means something.
This is not a substitute for a Gradle build; it cannot change native code, resources or plugins.
"""
import hashlib, os, struct, sys, zlib
from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat, pkcs12, load_der_public_key

MAGIC = b'APK Sig Block 42'
V2_ID, PAD_ID = 0x7109871A, 0x42726577
RSA_PKCS1_SHA256 = 0x0103
CHUNK = 1 << 20


def layout(data):
    eocd = data.rfind(b'PK\x05\x06')
    assert eocd >= 0 and eocd + 22 == len(data), 'unexpected EOCD position or archive comment'
    n_disk, n_total, cd_size, cd_off, clen = struct.unpack('<HHIIH', data[eocd + 8:eocd + 22])
    assert n_disk == n_total and cd_off + cd_size == eocd and clen == 0
    assert data[cd_off - 16:cd_off] == MAGIC, 'no APK signing block'
    size = struct.unpack('<Q', data[cd_off - 24:cd_off - 16])[0]
    sb = cd_off - size - 8
    assert struct.unpack('<Q', data[sb:sb + 8])[0] == size
    return dict(eocd=eocd, cd_off=cd_off, cd_size=cd_size, n=n_total, sb=sb)


def content_digest(entries, cd, eocd_bytes, sb_offset):
    eocd_bytes = bytearray(eocd_bytes)
    eocd_bytes[16:20] = struct.pack('<I', sb_offset)  # as if the central directory began at the signing block
    digests = []
    for section in (entries, cd, bytes(eocd_bytes)):
        for i in range(0, len(section), CHUNK):
            c = section[i:i + CHUNK]
            digests.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(digests)) + b''.join(digests)).digest()


def lp(b):  # uint32 length prefix
    return struct.pack('<I', len(b)) + b


def read_lp(buf, pos):
    n = struct.unpack('<I', buf[pos:pos + 4])[0]
    assert pos + 4 + n <= len(buf), 'length prefix runs past the buffer'
    return buf[pos + 4:pos + 4 + n], pos + 4 + n


def seq(buf):  # a buffer that is a run of length-prefixed items
    out, pos = [], 0
    while pos < len(buf):
        item, pos = read_lp(buf, pos)
        out.append(item)
    return out


def verify(path):
    data = open(path, 'rb').read()
    L = layout(data)
    block = data[L['sb'] + 8:L['cd_off'] - 24]
    pairs, pos = {}, 0
    while pos < len(block):
        n = struct.unpack('<Q', block[pos:pos + 8])[0]
        pid = struct.unpack('<I', block[pos + 8:pos + 12])[0]
        pairs[pid] = block[pos + 12:pos + 8 + n]
        pos += 8 + n
    assert pos == len(block), 'signing block pairs do not fill the block'
    assert V2_ID in pairs, 'no v2 signature'
    want = content_digest(data[:L['sb']], data[L['cd_off']:L['eocd']], data[L['eocd']:], L['sb'])
    signers_buf, end = read_lp(pairs[V2_ID], 0)
    assert end == len(pairs[V2_ID])
    signers = seq(signers_buf)
    assert len(signers) == 1, 'expected one signer'
    signed_data, p = read_lp(signers[0], 0)
    sigs_buf, p = read_lp(signers[0], p)
    pub_der, p = read_lp(signers[0], p)
    assert p == len(signers[0])
    digests_buf, q = read_lp(signed_data, 0)
    certs_buf, q = read_lp(signed_data, q)
    _attrs, q = read_lp(signed_data, q)
    pub = load_der_public_key(pub_der)
    checked = 0
    for s in seq(sigs_buf):
        algo = struct.unpack('<I', s[:4])[0]
        sig, _ = read_lp(s, 4)
        if algo == RSA_PKCS1_SHA256:
            pub.verify(sig, signed_data, padding.PKCS1v15(), hashes.SHA256())  # raises if wrong
            checked += 1
    assert checked, 'no RSA PKCS#1 v1.5 SHA-256 signature to check'
    got = {struct.unpack('<I', d[:4])[0]: read_lp(d, 4)[0] for d in seq(digests_buf)}
    assert got.get(RSA_PKCS1_SHA256) == want, 'content digest does not match the file'
    cert = x509.load_der_x509_certificate(seq(certs_buf)[0])
    assert cert.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo) == pub_der, 'certificate and key differ'
    return dict(subject=cert.subject.rfc4514_string(), cert_sha256=hashlib.sha256(cert.public_bytes(Encoding.DER)).hexdigest(), digest=want.hex())


def central(data, L):
    out, pos = [], L['cd_off']
    for _ in range(L['n']):
        assert data[pos:pos + 4] == b'PK\x01\x02'
        f = list(struct.unpack('<HHHHHHIIIHHHHHII', data[pos + 4:pos + 46]))
        nlen, xlen, clen = f[9], f[10], f[11]
        name = data[pos + 46:pos + 46 + nlen]
        out.append(dict(f=f, name=name.decode('utf8'), raw=data[pos:pos + 46 + nlen + xlen + clen]))
        pos += 46 + nlen + xlen + clen
    assert pos == L['eocd']
    return out


def local_payload(data, e):
    off = e['f'][OFFSET]
    assert data[off:off + 4] == b'PK\x03\x04'
    nlen, xlen = struct.unpack('<HH', data[off + 26:off + 30])
    start = off + 30 + nlen + xlen
    return data[start:start + e['f'][CSIZE]]


def inflate(method, payload):
    return payload if method == 0 else zlib.decompress(payload, -15)


def deflate(raw):
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return c.compress(raw) + c.flush()


METHOD, TIME, DATE, CRC, CSIZE, USIZE, OFFSET = 3, 4, 5, 6, 7, 8, 15  # indexes into a central-directory record
STORED_EXT = ('.png', '.jpg', '.jpeg', '.webp', '.gif', '.ttf', '.woff', '.woff2')


def repack(src, www, keystore, out, old_version=None, new_version=None):
    data = open(src, 'rb').read()
    L = layout(data)
    entries = central(data, L)
    by_name = {e['name']: e for e in entries}
    body = bytearray(data[:L['sb']])
    DOS_TIME, DOS_DATE = entries[0]['f'][TIME], entries[0]['f'][DATE]
    report = dict(changed=[], added=[], same=0)

    def append(name, raw, like=None):
        stored = like['f'][METHOD] == 0 if like else name.lower().endswith(STORED_EXT)
        payload = raw if stored else deflate(raw)
        crc = zlib.crc32(raw) & 0xFFFFFFFF
        bname = name.encode('utf8')
        off = len(body)
        extra = b''
        if stored:  # data must start on a 4-byte boundary; pad with a well-formed alignment field
            need = (-(off + 30 + len(bname))) % 4
            if need:
                total = need + 4 if need < 2 else need  # field is at least 6 bytes: 2 id + 2 size + 2 alignment
                while total < 6: total += 4
                extra = struct.pack('<HHH', 0xD935, total - 4, 4) + b'\0' * (total - 6)
        body.extend(struct.pack('<4sHHHHHIIIHH', b'PK\x03\x04', 20, 0, 0 if stored else 8, DOS_TIME, DOS_DATE, crc, len(payload), len(raw), len(bname), len(extra)) + bname + extra + payload)
        assert not stored or (off + 30 + len(bname) + len(extra)) % 4 == 0
        cd = struct.pack('<4sHHHHHHIIIHHHHHII', b'PK\x01\x02', 20, 20, 0, 0 if stored else 8, DOS_TIME, DOS_DATE, crc, len(payload), len(raw), len(bname), 0, 0, 0, 0, 0, off) + bname
        return cd

    new_cd = {}
    # 1. web assets
    for d, _, files in os.walk(www):
        for fn in sorted(files):
            full = os.path.join(d, fn)
            name = 'assets/public/' + os.path.relpath(full, www).replace(os.sep, '/')
            raw = open(full, 'rb').read()
            e = by_name.get(name)
            if e and (zlib.crc32(raw) & 0xFFFFFFFF) == e['f'][CRC] and len(raw) == e['f'][USIZE]:
                assert inflate(e['f'][METHOD], local_payload(data, e)) == raw
                report['same'] += 1
                continue
            new_cd[name] = append(name, raw, e)
            report['changed' if e else 'added'].append(name)
    # 2. versionName in the binary manifest (same length, UTF-16)
    if old_version and new_version:
        assert len(old_version) == len(new_version)
        e = by_name['AndroidManifest.xml']
        xml = inflate(e['f'][METHOD], local_payload(data, e))
        a, b = old_version.encode('utf-16le'), new_version.encode('utf-16le')
        assert xml.count(a) == 1, 'expected the old version string exactly once in the manifest'
        new_cd['AndroidManifest.xml'] = append('AndroidManifest.xml', xml.replace(a, b), e)
        report['manifest'] = f'{old_version} -> {new_version}'

    cd = b''.join(new_cd.pop(e['name'], e['raw']) for e in entries) + b''.join(new_cd.values())
    count = len(entries) + len(report['added'])
    sb_offset = len(body)
    eocd = struct.pack('<4sHHHHIIH', b'PK\x05\x06', 0, 0, count, count, len(cd), 0, 0)  # cd offset filled in below

    key, cert, _ = pkcs12.load_key_and_certificates(open(keystore, 'rb').read(), b'android')
    digest = content_digest(bytes(body), cd, eocd, sb_offset)
    signed_data = lp(lp(struct.pack('<I', RSA_PKCS1_SHA256) + lp(digest))) + lp(lp(cert.public_bytes(Encoding.DER))) + lp(b'')
    sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
    pub = key.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
    signer = lp(signed_data) + lp(lp(struct.pack('<I', RSA_PKCS1_SHA256) + lp(sig))) + lp(pub)
    v2 = lp(lp(signer))
    pair = lambda pid, val: struct.pack('<QI', len(val) + 4, pid) + val
    pairs = pair(V2_ID, v2)
    total = 8 + len(pairs) + 8 + 16
    pad = (-(total + 12)) % 4096  # round the block up to 4096 bytes, as apksigner does
    pairs += pair(PAD_ID, b'\0' * pad)
    size = len(pairs) + 8 + 16
    block = struct.pack('<Q', size) + pairs + struct.pack('<Q', size) + MAGIC
    assert len(block) % 4096 == 0
    eocd = struct.pack('<4sHHHHIIH', b'PK\x05\x06', 0, 0, count, count, len(cd), sb_offset + len(block), 0)
    open(out, 'wb').write(bytes(body) + block + cd + eocd)
    return report


if __name__ == '__main__':
    if sys.argv[1] == 'verify':
        print(verify(sys.argv[2]))
    else:
        print(repack(*sys.argv[1:7]))
