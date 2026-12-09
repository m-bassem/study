import {
  COURSES_STORAGE_KEY,
  DEFAULT_COURSES,
  readStudyProgress,
  readCourses,
  STUDY_PROGRESS_KEY,
  writeStudyProgress,
} from "./studyboard-data.js";

const WORKSPACE_KEY = "studyboard-workspace-v1";
const FILE_DATABASE = "studyboard-workspace-files";
const FILE_STORE = "files";
const courseNav = document.querySelector("#courseNav");
const courseSearch = document.querySelector("#courseSearch");
const planForm = document.querySelector("#planForm");
const planSubject = document.querySelector("#planSubject");
const planKind = document.querySelector("#planKind");
const planNumber = document.querySelector("#planNumber");
const plannedList = document.querySelector("#plannedList");
const planStatus = document.querySelector("#planStatus");
const filePicker = document.querySelector("#filePicker");
const fileDropzone = document.querySelector("#fileDropzone");
const fileList = document.querySelector("#fileList");
const fileStatus = document.querySelector("#fileStatus");
const workspaceSaved = document.querySelector("#workspaceSaved");
const workspaceSavedText = document.querySelector("#workspaceSavedText");

let planLoadFailed = false;
let coursesLoadFailed = false;
let courses = loadCourses();
let plannedItems = loadPlannedItems();
let fileDatabasePromise;
let objectUrls = [];

initializePage();

document.querySelector("#planForm").addEventListener("submit", addPlannedItem);
plannedList.addEventListener("change", handlePlannedItemChange);
plannedList.addEventListener("click", handlePlannedListClick);
filePicker.addEventListener("change", handleFileSelection);
courseSearch.addEventListener("input", renderCourseNav);
planSubject.addEventListener("change", refreshPlanNumbers);
planKind.addEventListener("change", refreshPlanNumbers);

courseNav.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-subject]");
  if (!button) return;
  const course = courses.find((item) => item.id === button.dataset.subject);
  if (!course) return;
  planSubject.value = button.dataset.subject;
  refreshPlanNumbers();
  setPlanStatus(`Course selected: ${course.name}.`);
});

for (const eventName of ["dragenter", "dragover"]) {
  fileDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    fileDropzone.classList.add("is-dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  fileDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    fileDropzone.classList.remove("is-dragging");
  });
}

fileDropzone.addEventListener("drop", (event) => {
  void addFiles(Array.from(event.dataTransfer?.files ?? []));
});

window.addEventListener("storage", (event) => {
  if (event.key === COURSES_STORAGE_KEY) {
    refreshCourses();
  }
  if (event.key === STUDY_PROGRESS_KEY) {
    renderPlannedItems();
  }
  if (event.key === WORKSPACE_KEY) {
    plannedItems = loadPlannedItems();
    renderPlannedItems();
    setWorkspaceSaved("Today's plan updated in another tab.");
  }
});

window.addEventListener("studyboard:progress-changed", renderPlannedItems);
window.addEventListener("studyboard:courses-changed", refreshCourses);

function initializePage() {
  const date = new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());
  document.querySelector("#sessionDate").textContent = date;
  document.querySelector("#planDate").textContent = date.toUpperCase();

  populateCourseSelect();
  refreshPlanNumbers();
  renderCourseNav();
  renderPlannedItems();
  document.querySelector("#courseTotal").textContent = String(courses.length).padStart(2, "0");
  void renderFiles();
  if (!planLoadFailed && !coursesLoadFailed) setWorkspaceSaved("All changes saved");
}

function loadCourses() {
  coursesLoadFailed = false;
  try {
    return readCourses();
  } catch (error) {
    console.error("Could not load saved courses for today's workspace.", error);
    coursesLoadFailed = true;
    setWorkspaceSaved("Saved courses could not be loaded.", true);
    setPlanStatus("Saved courses could not be loaded. Existing data has not been changed.", true);
    return DEFAULT_COURSES;
  }
}

function refreshCourses() {
  courses = loadCourses();
  populateCourseSelect(planSubject.value);
  refreshPlanNumbers();
  renderCourseNav();
  document.querySelector("#courseTotal").textContent = String(courses.length).padStart(2, "0");
  plannedItems = loadPlannedItems();
  renderPlannedItems();
}

function populateCourseSelect(selectedId = "") {
  planSubject.replaceChildren();
  courses.forEach((course) => {
    const option = document.createElement("option");
    option.value = course.id;
    option.textContent = course.name;
    planSubject.append(option);
  });
  if (courses.some((course) => course.id === selectedId)) {
    planSubject.value = selectedId;
  }
}

function refreshPlanNumbers() {
  const course = courses.find((item) => item.id === planSubject.value);
  const itemCount = course
    ? planKind.value === "sections" ? course.sectionCount : course.lectureCount
    : 0;
  const previousNumber = Number(planNumber.value) || 1;
  planNumber.replaceChildren();

  if (itemCount === 0) {
    const option = makeElement("option", "", "None available");
    option.value = "";
    planNumber.append(option);
    planNumber.disabled = true;
  } else {
    for (let number = 1; number <= itemCount; number += 1) {
      const option = makeElement("option", "", String(number).padStart(2, "0"));
      option.value = String(number);
      planNumber.append(option);
    }
    planNumber.disabled = false;
    planNumber.value = String(Math.min(previousNumber, itemCount));
  }

  planForm.querySelector('button[type="submit"]').disabled = itemCount === 0;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function loadPlannedItems() {
  try {
    const saved = localStorage.getItem(WORKSPACE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      throw new TypeError("Today's saved study plan has an invalid format.");
    }

    return parsed.filter((item) => {
      const course = courses.find((subject) => subject.id === item?.subjectId);
      const maximum = item?.kind === "sections" ? course?.sectionCount : course?.lectureCount;
      return item
        && typeof item.id === "string"
        && course
        && ["sections", "lectures"].includes(item.kind)
        && Number.isInteger(item.number)
        && item.number >= 1
        && item.number <= maximum;
    });
  } catch (error) {
    console.error("Could not load today's study plan.", error);
    planLoadFailed = true;
    setPlanStatus("Today's saved study plan could not be loaded.", true);
    setWorkspaceSaved("Today's plan could not be loaded.", true);
    return [];
  }
}

function savePlannedItems() {
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(plannedItems));
    setWorkspaceSaved("All changes saved");
    return true;
  } catch (error) {
    console.error("Could not save today's study plan.", error);
    setWorkspaceSaved("Today's plan could not be saved.", true);
    setPlanStatus("Today's plan could not be saved. Check your browser storage settings.", true);
    return false;
  }
}

function renderCourseNav() {
  const query = courseSearch.value.trim().toLocaleLowerCase();
  const filtered = courses.filter((course) => course.name.toLocaleLowerCase().includes(query));
  courseNav.replaceChildren();

  if (filtered.length === 0) {
    courseNav.append(makeElement("p", "empty-courses", "No courses match your search."));
    return;
  }

  filtered.forEach((subject) => {
    const button = makeElement("button", "course-link");
    button.type = "button";
    button.dataset.subject = subject.id;
    button.setAttribute("aria-label", `Select ${subject.name} for today's plan`);
    const icon = makeElement("span", "course-icon", subject.icon);
    icon.setAttribute("aria-hidden", "true");
    button.append(icon, makeElement("span", "course-name", subject.shortName));
    courseNav.append(button);
  });
}

function addPlannedItem(event) {
  event.preventDefault();
  const subjectId = planSubject.value;
  const kind = planKind.value;
  const number = Number(planNumber.value);
  const subject = courses.find((course) => course.id === subjectId);
  const maximum = kind === "sections" ? subject?.sectionCount : subject?.lectureCount;

  if (!subject || !["sections", "lectures"].includes(kind)
      || !Number.isInteger(number) || number < 1 || number > maximum) {
    setPlanStatus("Choose a valid course, section or lecture, and number.", true);
    return;
  }

  if (plannedItems.some((item) => item.subjectId === subjectId && item.kind === kind && item.number === number)) {
    setPlanStatus("That item is already in today's plan.");
    return;
  }

  const item = {
    id: `${subjectId}-${kind}-${String(number).padStart(2, "0")}-${Date.now()}`,
    subjectId,
    kind,
    number,
  };
  const previousItems = plannedItems;
  plannedItems = [...plannedItems, item];
  if (savePlannedItems()) {
    setPlanStatus(`${kind === "sections" ? "Section" : "Lecture"} ${String(number).padStart(2, "0")} added.`);
    renderPlannedItems();
  } else {
    plannedItems = previousItems;
  }
}

function readProgressForPlan() {
  try {
    return readStudyProgress(courses);
  } catch (error) {
    console.error("Could not read course progress for today's plan.", error);
    setPlanStatus("Course progress could not be loaded. Check your browser storage settings.", true);
    return {};
  }
}

function isItemComplete(item, progress) {
  const itemId = `item-${String(item.number).padStart(2, "0")}`;
  return Boolean(progress[item.subjectId]?.[item.kind]?.[itemId]);
}

function getItemName(item, progress) {
  const itemId = `item-${String(item.number).padStart(2, "0")}`;
  const namesKey = item.kind === "sections" ? "sectionNames" : "lectureNames";
  return progress[item.subjectId]?.[namesKey]?.[itemId] ?? "";
}

function renderPlannedItems() {
  const progress = readProgressForPlan();
  const fragment = document.createDocumentFragment();
  let completedCount = 0;

  if (plannedItems.length === 0) {
    plannedList.replaceChildren(makeElement(
      "li",
      "empty-plan",
      "Your plan is clear. Add a section or lecture above to get started.",
    ));
  } else {
    plannedItems.forEach((item) => {
      const subject = courses.find((course) => course.id === item.subjectId);
      const checked = isItemComplete(item, progress);
      if (checked) completedCount += 1;

      const row = makeElement("li", `planned-item${checked ? " is-complete" : ""}`);
      const checkbox = makeElement("input", "planned-checkbox");
      checkbox.type = "checkbox";
      checkbox.checked = checked;
      checkbox.dataset.planId = item.id;
      checkbox.setAttribute(
        "aria-label",
        `Mark ${item.kind === "sections" ? "Section" : "Lecture"} ${String(item.number).padStart(2, "0")} complete in ${subject.name}`,
      );
      const copy = makeElement("span", "planned-copy");
      copy.append(
        makeElement("span", "planned-title", getItemName(item, progress)
          || `${item.kind === "sections" ? "Section" : "Lecture"} ${String(item.number).padStart(2, "0")}`),
        makeElement("span", "planned-details", subject.name),
      );
      const remove = makeElement("button", "remove-plan-item", "×");
      remove.type = "button";
      remove.dataset.removePlan = item.id;
      remove.setAttribute("aria-label", `Remove item from today's plan`);
      row.append(checkbox, copy, remove);
      fragment.append(row);
    });
    plannedList.replaceChildren(fragment);
  }

  document.querySelector("#plannedTotal").textContent = String(plannedItems.length);
  document.querySelector("#plannedCompleted").textContent = String(completedCount);
}

function handlePlannedItemChange(event) {
  const checkbox = event.target;
  if (!(checkbox instanceof HTMLInputElement) || !checkbox.dataset.planId) return;
  const item = plannedItems.find((planned) => planned.id === checkbox.dataset.planId);
  if (!item) return;

  const itemId = `item-${String(item.number).padStart(2, "0")}`;
  try {
    const progress = readStudyProgress(courses);
    if (!progress[item.subjectId]) {
      progress[item.subjectId] = { sections: {}, lectures: {} };
    }
    if (checkbox.checked) {
      progress[item.subjectId][item.kind][itemId] = true;
    } else {
      delete progress[item.subjectId][item.kind][itemId];
    }
    writeStudyProgress(progress);
    setPlanStatus("Course progress updated and synced.");
    renderPlannedItems();
  } catch (error) {
    console.error("Could not sync this item with course progress.", error);
    checkbox.checked = !checkbox.checked;
    setPlanStatus("This item could not sync with course progress. Check browser storage settings.", true);
  }
}

function handlePlannedListClick(event) {
  const button = event.target.closest("button[data-remove-plan]");
  if (!button) return;
  if (!window.confirm("Remove this item from today's plan? Its saved course progress will not change.")) return;

  const previousItems = plannedItems;
  plannedItems = plannedItems.filter((item) => item.id !== button.dataset.removePlan);
  if (savePlannedItems()) {
    setPlanStatus("Item removed from today's plan.");
    renderPlannedItems();
  } else {
    plannedItems = previousItems;
  }
}

async function openFileDatabase() {
  if (!("indexedDB" in window)) {
    throw new Error("This browser does not support local file storage.");
  }
  if (fileDatabasePromise) return fileDatabasePromise;

  fileDatabasePromise = new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(FILE_DATABASE, 1);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(FILE_STORE)) {
        database.createObjectStore(FILE_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local file storage."));
    request.onblocked = () => reject(new Error("Local file storage is blocked by another browser tab."));
  }).catch((error) => {
    fileDatabasePromise = undefined;
    throw error;
  });

  return fileDatabasePromise;
}

async function storeFile(file) {
  const database = await openFileDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(FILE_STORE, "readwrite");
    const id = typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    transaction.objectStore(FILE_STORE).put({
      id,
      name: file.name,
      type: file.type,
      size: file.size,
      lastModified: file.lastModified,
      blob: file,
    });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error(`Could not save ${file.name}.`));
    transaction.onabort = () => reject(transaction.error ?? new Error(`Saving ${file.name} was cancelled.`));
  });
}

async function readFiles() {
  const database = await openFileDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(FILE_STORE, "readonly").objectStore(FILE_STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not read saved study files."));
  });
}

async function deleteFile(id) {
  const database = await openFileDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(FILE_STORE, "readwrite");
    transaction.objectStore(FILE_STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not remove this study file."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Removing this study file was cancelled."));
  });
}

async function handleFileSelection() {
  const files = Array.from(filePicker.files ?? []);
  filePicker.value = "";
  await addFiles(files);
}

async function addFiles(files) {
  if (files.length === 0) return;
  setFileStatus("Saving files on this device…");
  let savedCount = 0;
  const failures = [];

  for (const file of files) {
    try {
      await storeFile(file);
      savedCount += 1;
    } catch (error) {
      console.error(`Could not save study file "${file.name}".`, error);
      failures.push(file.name);
    }
  }

  await renderFiles();
  if (failures.length > 0) {
    setFileStatus(`${savedCount} saved; ${failures.length} could not be saved. Browser storage may be full.`, true);
  } else {
    setFileStatus(`${savedCount} file${savedCount === 1 ? "" : "s"} saved on this device.`);
  }
}

async function renderFiles() {
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls = [];

  try {
    const files = await readFiles();
    files.sort((first, second) => second.lastModified - first.lastModified);
    const fragment = document.createDocumentFragment();

    files.forEach((file) => {
      const row = makeElement("li", "file-item");
      const extension = file.name.includes(".") ? file.name.split(".").pop().slice(0, 4) : "FILE";
      const icon = makeElement("span", "file-icon", extension);
      icon.setAttribute("aria-hidden", "true");
      const copy = makeElement("span", "file-copy");
      const link = makeElement("a", "file-name", file.name);
      const url = URL.createObjectURL(file.blob);
      objectUrls.push(url);
      link.href = url;
      link.download = file.name;
      const metadata = makeElement("span", "file-meta", formatFileSize(file.size));
      copy.append(link, metadata);
      const remove = makeElement("button", "file-remove", "×");
      remove.type = "button";
      remove.dataset.removeFile = file.id;
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      row.append(icon, copy, remove);
      fragment.append(row);
    });

    fileList.replaceChildren(fragment);
    document.querySelector("#fileTotal").textContent = String(files.length);
    if (files.length === 0) {
      fileList.append(makeElement("li", "empty-plan", "No files added yet."));
    }
  } catch (error) {
    console.error("Could not load study files from browser storage.", error);
    setFileStatus("Study files could not be loaded. Check your browser storage settings.", true);
  }
}

fileList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-remove-file]");
  if (!button) return;
  if (!window.confirm("Remove this file from your study workspace?")) return;

  try {
    await deleteFile(button.dataset.removeFile);
    setFileStatus("File removed from this device.");
    await renderFiles();
  } catch (error) {
    console.error("Could not remove a study file.", error);
    setFileStatus("The file could not be removed from browser storage.", true);
  }
});

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function setPlanStatus(message, isError = false) {
  planStatus.textContent = message;
  planStatus.classList.toggle("is-error", isError);
}

function setFileStatus(message, isError = false) {
  fileStatus.textContent = message;
  fileStatus.classList.toggle("is-error", isError);
}

function setWorkspaceSaved(message, isError = false) {
  workspaceSavedText.textContent = message;
  workspaceSaved.classList.toggle("is-error", isError);
}
