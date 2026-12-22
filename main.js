// main.js: the page. It keeps the tasks in one variable, draws them, and
// turns clicks and key presses into the changes in tasks.js.

import {
  MAX_LENGTH,
  FILTERS,
  addTask,
  toggleTask,
  editTask,
  removeTask,
  clearDone,
  filterTasks,
  leftText,
} from "./tasks.js";
import { loadTasks, saveTasks } from "./storage.js";

const $ = (selector) => document.querySelector(selector);

// The browser can have storage turned off; then even reading localStorage throws.
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

let tasks = [];
let filter = "all";
let editingId = null;

const EMPTY = {
  all: "Nothing here yet. Add your first task above.",
  active: "Nothing left to do.",
  done: "Nothing ticked off yet.",
};

// Every change goes through here: keep the new array, save it,
// say what happened, then draw the page again.
function update(next, message) {
  tasks = next;
  editingId = null;

  if (saveTasks(storage, tasks)) {
    say(message);
  } else {
    say(
      "This browser did not let the board save, so this change will be gone after a refresh.",
      "error"
    );
  }

  render();
}

// A line in #status, which screen readers read out.
function say(message, kind = "info") {
  const status = $("#status");
  status.textContent = message;
  status.dataset.kind = kind;
}

// The filter lives in the address, such as #active.
function filterFromAddress() {
  const name = location.hash.slice(1);
  return FILTERS.includes(name) ? name : "all";
}

// Draw the list again and restore focus to the relevant control.
function render() {
  const before = document.activeElement;
  const item = before && before.closest ? before.closest(".task") : null;
  const part = before && before.dataset ? before.dataset.part : null;

  drawList();

  for (const button of document.querySelectorAll(".filters button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.filter === filter)
    );
  }

  $("#clear-done").hidden = !tasks.some((task) => task.done);

  const editBox = $("#task-list .edit-box");

  if (editBox) {
    editBox.focus();
    editBox.select();
  } else if (item && part) {
    const wanted = part === "edit-box" ? "edit" : part;
    const again = $(
      `#task-list .task[data-id="${item.dataset.id}"] [data-part="${wanted}"]`
    );

    (again || $("#task-text")).focus();
  }
}

// The filter buttons change the address; hashchange redraws the page.
function setupFilters() {
  $(".filters").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-filter]");

    if (button) {
      location.hash = button.dataset.filter;
    }
  });

  window.addEventListener("hashchange", () => {
    filter = filterFromAddress();
    render();
  });

  $("#clear-done").addEventListener("click", () => {
    const count = tasks.filter((task) => task.done).length;

    update(
      clearDone(tasks),
      `Cleared ${count} done ${count === 1 ? "task" : "tasks"}.`
    );
  });
}

// TODO 7: create each task item safely with DOM methods.
function taskItem(task) {
  const item = document.createElement("li");
  item.className = "task";

  if (task.done) {
    item.classList.add("done");
  }

  item.dataset.id = task.id;

  if (task.id === editingId) {
    const editBox = document.createElement("input");
    editBox.className = "edit-box";
    editBox.type = "text";
    editBox.value = task.text;
    editBox.maxLength = MAX_LENGTH;
    editBox.dataset.part = "edit-box";
    editBox.setAttribute("aria-label", "Edit task");

    item.append(editBox);
    return item;
  }

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.id = `task-${task.id}`;
  checkbox.checked = task.done;
  checkbox.dataset.part = "check";

  const label = document.createElement("label");
  label.htmlFor = checkbox.id;
  label.textContent = task.text;

  const actions = document.createElement("span");
  actions.className = "task-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "edit";
  editButton.dataset.part = "edit";
  editButton.textContent = "Edit";
  editButton.setAttribute("aria-label", `Edit: ${task.text}`);

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "delete";
  deleteButton.dataset.part = "delete";
  deleteButton.textContent = "Delete";
  deleteButton.setAttribute("aria-label", `Delete: ${task.text}`);

  actions.append(editButton, deleteButton);
  item.append(checkbox, label, actions);

  return item;
}

function drawList() {
  const list = $("#task-list");
  const shownTasks = filterTasks(tasks, filter);

  list.replaceChildren();

  shownTasks.forEach((task) => {
    list.append(taskItem(task));
  });

  $("#count").textContent = leftText(tasks);
  $("#empty").textContent = shownTasks.length === 0 ? EMPTY[filter] : "";
}

// TODO 8: set up the form and task-list event listeners.
function setupEvents() {
  const form = $("#new-task");
  const box = $("#task-text");
  const list = $("#task-list");

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    try {
      const nextTasks = addTask(tasks, box.value);
      const addedTask = nextTasks[nextTasks.length - 1];

      update(nextTasks, `Added: ${addedTask.text}`);
      box.value = "";
    } catch (err) {
      say(err.message, "error");
    }

    box.focus();
  });

  list.addEventListener("click", (event) => {
    const item = event.target.closest(".task");
    if (!item) return;

    const id = Number(item.dataset.id);
    const task = tasks.find((task) => task.id === id);
    const part = event.target.dataset.part;

    if (!task) return;

    if (part === "check") {
      const message = task.done
        ? `Marked active: ${task.text}`
        : `Completed: ${task.text}`;

      update(toggleTask(tasks, id), message);
    } else if (part === "delete") {
      update(removeTask(tasks, id), `Deleted: ${task.text}`);
    } else if (part === "edit") {
      editingId = id;
      render();
    }
  });

  list.addEventListener("keydown", (event) => {
    const editBox = event.target.closest(".edit-box");
    if (!editBox) return;

    if (event.key === "Escape") {
      editingId = null;
      render();
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      const item = editBox.closest(".task");
      const id = Number(item.dataset.id);

      try {
        const nextTasks = editTask(tasks, id, editBox.value);
        const updatedTask = nextTasks.find((task) => task.id === id);

        editingId = null;
        update(nextTasks, `Updated: ${updatedTask.text}`);
      } catch (err) {
        say(err.message, "error");
        editBox.focus();
      }
    }
  });
}

// A TODO that is not written yet: say so at the bottom of the page.
let shownTodo = Infinity;

function showProblem(err) {
  const box = $("#todo-note");
  const todo = /^TODO (\d+)/.exec(err.message);

  if (todo && Number(todo[1]) > shownTodo) return;
  if (todo) shownTodo = Number(todo[1]);

  box.textContent = todo
    ? `${err.message}. Write it, save, and reload the page. node check.mjs shows what it must do.`
    : `Something went wrong: ${err.message}. Press F12 and open the Console to see where.`;

  box.hidden = false;
}

function start() {
  $("#today").textContent = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (!$("#new-task") || !$("#task-text") || !$("#status")) {
    throw new Error("TODO 1: the form and #status are not in index.html yet");
  }

  for (const selector of [
    ".filters",
    "#task-list",
    "#empty",
    "#count",
    "#clear-done",
  ]) {
    if (!$(selector)) {
      throw new Error(`TODO 2: ${selector} is not in index.html yet`);
    }
  }

  try {
    tasks = loadTasks(storage);
  } catch (err) {
    showProblem(err);
  }

  filter = filterFromAddress();
  setupFilters();
  setupEvents();
  render();
}

try {
  start();
} catch (err) {
  showProblem(err);
}

window.dayBoard = {
  get tasks() {
    return tasks;
  },
};