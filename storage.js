// storage.js: keeping the tasks after a refresh. In the page, storage is the browser's localStorage; check.mjs
// passes a stand-in with the same two methods, so these functions can be tested without a browser.
//
// localStorage keeps text only, one value per key, for this site, in this browser. Every page on the same
// address shares it (all your GitHub Pages projects live on YOUR-NAME.github.io), so the key starts with
// the app's name.

export const STORAGE_KEY = 'day-board.tasks';


export function saveTasks(storage, tasks) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}

export function loadTasks(storage) {
  let savedText;

  try {
    savedText = storage.getItem(STORAGE_KEY);
  } catch {
    return [];
  }

  if (savedText === null) {
    return [];
  }

  let savedTasks;

  try {
    savedTasks = JSON.parse(savedText);
  } catch {
    return [];
  }

  if (!Array.isArray(savedTasks)) {
    return [];
  }

  return savedTasks
    .filter((task) =>
      task !== null &&
      typeof task === "object" &&
      !Array.isArray(task) &&
      Number.isInteger(task.id) &&
      typeof task.text === "string" &&
      task.text.trim().length > 0 &&
      typeof task.done === "boolean"
    )
    .map(({ id, text, done }) => ({ id, text, done }));
}