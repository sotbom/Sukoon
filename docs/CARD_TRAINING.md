# Training the CNIC model on your own computer

The tool is in `tools/card-train/` (D-130). It learns to tell an original CNIC from a copy, notices edited text, and shows how well the
reader reads. Everything happens on one computer. The app does not use the model yet.

## What you need

- Windows 10 or 11, 64-bit, with 8 GB of memory and about 2 GB of free space. No graphics card and no Google Colab.
- Python 3.11 to 3.14 from python.org. Tick "Add python.exe to PATH" when you install it.
- The internet once, for `1-install.bat`. After that you can turn it off.

## Steps

1. Unzip `sukoon-card-training.zip`. Do not put it in OneDrive.
2. Double-click `1-install.bat`. Then try `0-try-made-up-cards.bat`, to practise on made-up cards.
3. Take the pictures with the phone's camera, as JPG. Turn off Google Photos backup first. Copy them with a USB cable, not with WhatsApp.
4. Double-click `2-open.bat`. Bring in the pictures, go through them one by one, then press Train now.

| Cards | What it is good for |
|---|---|
| 5 originals and 5 copies | Trying the steps. The result means little. |
| 30 originals and 30 copies, from different people | A first honest result. |
| 200 or more of each | Before the model may help to refuse anyone. |

For each card: 3 pictures of the front and 3 of the back, in different light. Mix the copies: a colour print, a photocopy, a laminated
copy. Use more than one printer and more than one phone. Ask every person first. Destroy the copies afterwards, and never make a plastic card.

## Where things are

`C:\Users\<you>\sukoon-cards`: `pictures` (yours), `prepared` (covered cards), `private` (your corrections, with real names and numbers) and
`model` (numbers only, and `result.txt`). The tool refuses a folder that is synced to the internet or that is inside a code project.
**Only `result.txt` may be shared.** It holds counts and mixed-up letters, and no name or number.

## How it works

- **Crop:** the edges are found, and you correct them. **Cover:** the face, the code, and all print that is not the same on every card get a
  plain grey block, also what the reader cannot read, such as Urdu. You can add and remove blocks. A block, not a blur: a blurred number can
  sometimes be read again. The original-or-copy model only ever sees the covered card.
- **Original or copy** (front and back apart): the card in 15 pieces and as a whole, seen by MobileNetV3-small (trained before on ordinary
  pictures), and the fineness of the print, where printer dots and paper show. Ridge regression on top, so that few cards are enough.
- **Edited text:** before the text is covered, each line is measured: sharpness, darkness, the paper behind it, and the shape of the letters.
  Only the difference from the other lines of the same card is kept. The tool makes its own examples by changing lines on your pictures:
  text typed in another font, and digits moved from elsewhere on the card.
- **Reading:** the page runs the app's own reader (`www/js/card-reader.js`). Your corrections measure it. They do not train it yet.
- **Honest numbers:** whole cards are kept out in turn, with their copies, and the result is counted only on those.

## Limits

- It knows only the kinds of copy it was shown. No model catches every counterfeit.
- An edit that is printed and photographed again is harder to see. The app's live picture shows about 15 points per millimetre: enough for
  another font or a clear patch, and not always enough for the dots of a good printer. Keep the full-size pictures, to train on finer detail later.
- On made-up cards the results show only that the steps work.

For developers: `python tools/card-train/card_train.py --help`; `node tools/card-train/pack.mjs <folder>` makes the folder for the zip.
