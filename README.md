# Day Board

A to-do board in plain JavaScript: add, edit, tick off, delete and filter tasks, kept in the browser after a refresh.

**Built for:** Workora Web Development, Task 3 (Interactive Task Board in JavaScript)

**See it live:** PASTE YOUR LIVE ADDRESS HERE

![Day Board in a browser](screenshot.png)

## What it does

- Add a task with Enter or the Add button; an empty or too long task gets a clear message
- Tick a task off, edit its words in place, or delete it
- Filters for All, Active and Done, kept in the address so a refresh keeps them
- Tasks saved in localStorage as JSON, and checked when they are read back
- Words always shown as text with textContent, never run as HTML
- Works with the keyboard alone, and a screen reader hears every change

## Running it locally

You need Node.js 20 or newer for the small web server and the checks. There is nothing to install with npm.

1. In this folder, run `node serve.mjs`.
2. Open http://localhost:8080 in your browser.
3. Run the checks: `node check.mjs`.

## How I checked it

- `node check.mjs` runs the checks that came with the task.
- WRITE ONE OR TWO LINES ON WHAT ELSE YOU TESTED BY HAND.

## What this project taught me

WRITE TWO OR THREE SENTENCES IN YOUR OWN WORDS: WHAT WAS NEW, WHAT WAS HARD, WHAT YOU WOULD DO NEXT.
