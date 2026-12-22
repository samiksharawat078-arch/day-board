// tasks.js: the tasks as plain data, and every change you can make to them. Nothing here touches the page,
// so check.mjs can test each function on its own; main.js draws the result.
//
// A task is an object: { id: 3, text: 'Push the landing page', done: false }. The board is an array of them,
// in the order they were added. No function here changes the array or the tasks it is given: each one
// returns a new array, and main.js swaps its old one for it: tasks = addTask(tasks, text).

export const MAX_LENGTH = 120;
export const FILTERS = ['all', 'active', 'done'];

export function cleanText(text) {
  const cleaned = text.trim().replace(/\s+/g, " ");

  if (cleaned.length === 0) {
    throw new Error("Write a few words first.");
  }

  if (cleaned.length > MAX_LENGTH) {
    throw new Error(
      `Keep it to ${MAX_LENGTH} characters: this one has ${cleaned.length}.`
    );
  }

  return cleaned;
}

export function addTask(tasks, text) {
  const nextId =
    tasks.length === 0
      ? 1
      : Math.max(...tasks.map((task) => task.id)) + 1;

  return [
    ...tasks,
    {
      id: nextId,
      text: cleanText(text),
      done: false,
    },
  ];
}

export function toggleTask(tasks, id) {
  return tasks.map((task) =>
    task.id === id
      ? { ...task, done: !task.done }
      : task
  );
}

export function editTask(tasks, id, text) {
  const cleanedText = cleanText(text);

  return tasks.map((task) =>
    task.id === id
      ? { ...task, text: cleanedText }
      : task
  );
}

export function removeTask(tasks, id) {
  return tasks.filter((task) => task.id !== id);
}

export function clearDone(tasks) {
  return tasks.filter((task) => !task.done);
}


export function filterTasks(tasks, filter) {
  if (filter === "active") {
    return tasks.filter((task) => !task.done);
  }

  if (filter === "done") {
    return tasks.filter((task) => task.done);
  }

  // "all" and any unrecognized filter show every task.
  return [...tasks];
}

export function leftText(tasks) {
  if (tasks.length === 0) {
    return "No tasks yet";
  }

  const remaining = tasks.filter((task) => !task.done).length;

  if (remaining === 0) {
    return "All done";
  }

  return remaining === 1
    ? "1 task left"
    : `${remaining} tasks left`;
}