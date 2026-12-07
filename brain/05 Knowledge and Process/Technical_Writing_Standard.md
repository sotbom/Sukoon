---
title: Technical Writing Standard
type: process
owner: product owner
adopted: 2026-11-19
---

# Technical Writing Standard

## Purpose
Use ASD-STE100 Simplified Technical English principles to make project documentation clear, consistent and easy to understand.
The goal is to help product owners, developers, AI assistants and future team members understand the application without unnecessary confusion.

## Writing principles
1. Use short and direct sentences.
2. Use one main idea per sentence.
3. Prefer familiar words over complex alternatives.
4. Use the same technical term consistently.
5. Prefer active voice when it makes the responsible actor clear.
6. Explain technical terms when they first appear.
7. Avoid unnecessary abbreviations.
8. Avoid vague statements.
9. Separate confirmed facts from assumptions.
10. Write instructions in a clear sequence.

## Requirements
Write requirements so that they can be understood and tested. Each requirement identifies:
- The responsible system or user.
- The required action.
- The expected result.
- Relevant conditions or restrictions.

Avoid unclear words: properly, efficiently, intelligently, seamlessly, user-friendly, as appropriate.
If these concepts are necessary, define measurable acceptance criteria.

## Technical documentation
Use consistent terminology for database tables and fields, API endpoints, application components, user roles, features, workflows, and authentication and authorization.
Do not change technical names to make the language simpler. See [[Glossary]].

## Feature status
Use these status labels consistently: **Planned, In Progress, Partially Implemented, Implemented, Tested, Verified, Blocked**.
Do not confuse implementation with verification. The definitions for this project are in [[Glossary]] (section "Status labels").

## Accuracy
- Clarity must never change technical meaning.
- Do not remove important technical details to make a document shorter.
- Do not invent missing information.
- Record uncertainties explicitly.

## Scope
Apply these principles to ProjectBrain documentation, technical instructions, requirements, architecture descriptions, development reports and acceptance criteria.
Do not enforce strict STE writing on marketing copy, brand messaging, emotional user communications or creative content.

## Compliance
This document adopts selected principles from ASD-STE100. It does not claim full ASD-STE100 compliance.
When formal compliance is required, consult the official ASD-STE100 Issue 9 standard and apply its complete writing rules and controlled dictionary.

## Review rule (added by Claude, 19 Nov 2026; owner to confirm)
Claude asks the owner for approval before it makes substantial changes to existing documentation. A substantial change alters a status label, a requirement, a term used in many files, or a procedure. The first review is in [[Documentation_Review_Report_2026-11-18]].
