# Day Board

A to-do board in plain JavaScript: add, edit, tick off, delete and filter tasks, kept in the browser after a refresh.

**Built for:** Workora Web Development, Task 3 (Interactive Task Board in JavaScript)

**See it live:**  https://samiksharawat078-arch.github.io/day-board/

![Day Board in a browser](image2.png)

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
- node check.mjs passed all checks.
- I tested adding, editing, completing, deleting and filtering tasks, clearing completed tasks, and refreshing to check that tasks stayed saved.

## What this project taught me
I learned how to use JavaScript to add, update, filter and save tasks. The hardest part was keeping the task list and its controls in sync when something changed. Next, I want to improve the design and add another useful feature.
