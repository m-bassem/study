import {
  addCustomCourse,
  COURSES_STORAGE_KEY,
  DEFAULT_COURSES,
  readStudyProgress,
  readCourses,
  removeCourse,
  STUDY_PROGRESS_KEY,
  writeStudyProgress,
} from "./studyboard-data.js";

const courseNav = document.querySelector("#courseNav");
const courseSearch = document.querySelector("#courseSearch");
const sectionsList = document.querySelector("#sectionsList");
const lecturesList = document.querySelector("#lecturesList");
const saveStatus = document.querySelector("#saveStatus");
const saveStatusText = document.querySelector("#saveStatusText");
const toast = document.querySelector("#toast");
const courseDialog = document.querySelector("#courseDialog");
const courseForm = document.querySelector("#courseForm");
const courseFormStatus = document.querySelector("#courseFormStatus");

let toastTimeout;
let coursesLoadFailed = false;
let courses = loadCourses();
let progress = loadProgress();
let activeSubjectId = courses[0]?.id ?? "";

window.addEventListener("storage", (event) => {
  if (event.key === STUDY_PROGRESS_KEY) {
    progress = loadProgress();
    render();
  }
  if (event.key === COURSES_STORAGE_KEY) {
    refreshCourses();
  }
});

window.addEventListener("studyboard:courses-changed", refreshCourses);

window.addEventListener("studyboard:progress-changed", () => {
  progress = loadProgress();
  renderCourseNav();
  updateProgressUI();
});

document.querySelector("#courseSearch").addEventListener("input", renderCourseNav);
document.querySelector("#resetProgress").addEventListener("click", resetProgress);
document.querySelector("#addCourseButton").addEventListener("click", openCourseDialog);
document.querySelector("#deleteCourseButton").addEventListener("click", deleteActiveCourse);
document.querySelector("#cancelCourseDialog").addEventListener("click", () => courseDialog.close());
document.querySelector("#cancelCourseButton").addEventListener("click", () => courseDialog.close());
courseForm.addEventListener("submit", handleCourseFormSubmit);
courseDialog.addEventListener("close", () => {
  courseForm.reset();
  courseFormStatus.textContent = "";
  courseFormStatus.classList.remove("is-error");
});
courseNav.addEventListener("click", handleCourseSelection);
sectionsList.addEventListener("change", handleTaskChange);
lecturesList.addEventListener("change", handleTaskChange);
sectionsList.addEventListener("input", handleTaskNameChange);
lecturesList.addEventListener("input", handleTaskNameChange);

courseSearch.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    courseSearch.value = "";
    renderCourseNav();
    courseSearch.blur();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !isTypingTarget(event.target)) {
    event.preventDefault();
    courseSearch.focus();
  }
});

function isTypingTarget(target) {
  return target instanceof HTMLElement
    && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

function loadCourses() {
  coursesLoadFailed = false;
  try {
    return readCourses();
  } catch (error) {
    console.error("Could not load saved courses.", error);
    coursesLoadFailed = true;
    setSaveStatus("Saved courses could not be loaded.", true);
    showToast("Saved courses could not be loaded. Existing data has not been changed.", true);
    return DEFAULT_COURSES;
  }
}

function refreshCourses() {
  courses = loadCourses();
  progress = loadProgress();
  if (!courses.some((course) => course.id === activeSubjectId)) {
    activeSubjectId = courses[0]?.id ?? "";
  }
  render();
}

function loadProgress() {
  try {
    if (!coursesLoadFailed) setSaveStatus("All changes saved");
    return readStudyProgress(courses);
  } catch (error) {
    console.error("Could not load saved study progress.", error);
    setSaveStatus("Saved progress could not be loaded.", true);
    showToast("Saved progress could not be loaded. Your existing data has not been changed.", true);
    return {};
  }
}

function openCourseDialog() {
  courseDialog.showModal();
  document.querySelector("#courseName").focus();
}

function handleCourseFormSubmit(event) {
  event.preventDefault();
  const formData = new FormData(courseForm);

  try {
    const course = addCustomCourse({
      name: formData.get("courseName"),
      sectionCount: Number(formData.get("sectionCount")),
      lectureCount: Number(formData.get("lectureCount")),
    });
    courses = readCourses();
    progress = loadProgress();
    activeSubjectId = course.id;
    courseDialog.close();
    render();
    showToast(`${course.name} was added and saved.`);
  } catch (error) {
    console.error("Could not add this course.", error);
    courseFormStatus.textContent = error instanceof Error ? error.message : "The course could not be saved.";
    courseFormStatus.classList.add("is-error");
  }
}

function countCompleted(items) {
  return Object.values(items).filter(Boolean).length;
}

function getSubjectProgress(subjectId) {
  if (!progress[subjectId]) {
    progress[subjectId] = { sections: {}, lectures: {}, sectionNames: {}, lectureNames: {} };
  }
  progress[subjectId].sectionNames ??= {};
  progress[subjectId].lectureNames ??= {};
  return progress[subjectId];
}

function getCounts(subjectId) {
  const course = courses.find((item) => item.id === subjectId);
  const saved = getSubjectProgress(subjectId);
  const sections = countCompleted(saved.sections);
  const lectures = countCompleted(saved.lectures);
  const totalItems = (course?.sectionCount ?? 0) + (course?.lectureCount ?? 0);
  const total = sections + lectures;
  return {
    sections,
    lectures,
    total,
    totalItems,
    percent: totalItems === 0 ? 0 : Math.round((total / totalItems) * 100),
  };
}

function getOverallCounts() {
  return courses.reduce((totals, course) => {
    const counts = getCounts(course.id);
    totals.sections += counts.sections;
    totals.lectures += counts.lectures;
    totals.totalSections += course.sectionCount;
    totals.totalLectures += course.lectureCount;
    return totals;
  }, { sections: 0, lectures: 0, totalSections: 0, totalLectures: 0 });
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderCourseNav() {
  const query = courseSearch.value.trim().toLocaleLowerCase();
  const filtered = courses.filter((course) => course.name.toLocaleLowerCase().includes(query));
  courseNav.replaceChildren();

  if (filtered.length === 0) {
    courseNav.append(makeElement("p", "empty-courses", "No courses match your search."));
    return;
  }

  filtered.forEach((course) => {
    const counts = getCounts(course.id);
    const button = makeElement("button", "course-link");
    button.type = "button";
    button.dataset.subject = course.id;
    button.setAttribute("aria-pressed", String(course.id === activeSubjectId));

    const icon = makeElement("span", "course-icon", course.icon);
    icon.setAttribute("aria-hidden", "true");
    const name = makeElement("span", "course-name", course.shortName);
    const count = makeElement("span", "course-mini-count", `${counts.total}/${counts.totalItems}`);

    button.append(icon, name, count);
    courseNav.append(button);
  });
}

function renderTaskList(container, course, kind, label) {
  const saved = getSubjectProgress(course.id)[kind];
  const names = getSubjectProgress(course.id)[kind === "sections" ? "sectionNames" : "lectureNames"];
  const itemCount = kind === "sections" ? course.sectionCount : course.lectureCount;
  const fragment = document.createDocumentFragment();

  if (itemCount === 0) {
    fragment.append(makeElement("li", "empty-plan", `No ${label.toLocaleLowerCase()}s for this course.`));
  }

  for (let number = 1; number <= itemCount; number += 1) {
    const itemId = `item-${String(number).padStart(2, "0")}`;
    const item = makeElement("li", "task-item");
    const itemLabel = makeElement("label", "task-label");
    const checkbox = makeElement("input", "task-checkbox");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(saved[itemId]);
    checkbox.dataset.subject = course.id;
    checkbox.dataset.kind = kind;
    checkbox.dataset.item = itemId;
    checkbox.setAttribute("aria-label", `${label} ${number}`);

    const nameWrap = makeElement("span", "task-name-wrap");
    const name = makeElement("input", "task-name");
    name.type = "text";
    name.maxLength = 80;
    name.value = names[itemId] ?? "";
    name.placeholder = `${label} name`;
    name.dataset.subject = course.id;
    name.dataset.kind = kind;
    name.dataset.item = itemId;
    name.setAttribute("aria-label", `Name for ${label} ${number}`);
    nameWrap.append(name);
    const index = makeElement("span", "task-number", `${String(number).padStart(2, "0")}`);
    itemLabel.append(checkbox, nameWrap, index);
    item.append(itemLabel);
    fragment.append(item);
  }

  container.replaceChildren(fragment);
}

function handleCourseSelection(event) {
  const button = event.target.closest("button[data-subject]");
  if (!button || !courses.some((course) => course.id === button.dataset.subject)) return;

  activeSubjectId = button.dataset.subject;
  render();
}

function handleTaskNameChange(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "text" || !input.dataset.item) return;

  const { subject, kind, item } = input.dataset;
  const course = courses.find((entry) => entry.id === subject);
  const numberMatch = /^item-(\d+)$/.exec(item ?? "");
  const number = numberMatch ? Number(numberMatch[1]) : 0;
  const maximum = kind === "sections" ? course?.sectionCount : course?.lectureCount;
  if (!course || !["sections", "lectures"].includes(kind)
      || !Number.isInteger(number) || number < 1 || number > maximum) {
    return;
  }

  const saved = getSubjectProgress(subject);
  const namesKey = kind === "sections" ? "sectionNames" : "lectureNames";
  const name = input.value.trim().slice(0, 80);
  if (name) {
    saved[namesKey][item] = name;
  } else {
    delete saved[namesKey][item];
  }
  persistProgress();
}

function handleTaskChange(event) {
  const checkbox = event.target;
  if (!(checkbox instanceof HTMLInputElement) || checkbox.type !== "checkbox") return;

  const { subject, kind, item } = checkbox.dataset;
  const course = courses.find((entry) => entry.id === subject);
  const numberMatch = /^item-(\d+)$/.exec(item ?? "");
  const number = numberMatch ? Number(numberMatch[1]) : 0;
  const maximum = kind === "sections" ? course?.sectionCount : course?.lectureCount;
  if (!course || !["sections", "lectures"].includes(kind)
      || !Number.isInteger(number) || number < 1 || number > maximum) {
    return;
  }

  const saved = getSubjectProgress(subject);
  if (checkbox.checked) {
    saved[kind][item] = true;
  } else {
    delete saved[kind][item];
  }

  persistProgress();
  updateProgressUI();
}

function persistProgress() {
  try {
    writeStudyProgress(progress);
    setSaveStatus("All changes saved");
    showToast("Progress saved on this device.");
  } catch (error) {
    console.error("Could not save study progress.", error);
    setSaveStatus("Progress could not be saved.", true);
    showToast("Progress could not be saved. Check your browser storage settings.", true);
  }
}

function setSaveStatus(message, isError = false) {
  saveStatusText.textContent = message;
  saveStatus.classList.toggle("is-error", isError);
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.classList.add("is-visible");
  toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), 2200);
}

function deleteActiveCourse() {
  const course = courses.find((item) => item.id === activeSubjectId);
  if (!course) return;
  if (!window.confirm(`Delete "${course.name}"? Its saved progress and today's workspace items will also be removed.`)) return;

  try {
    removeCourse(course.id);
    courses = readCourses();
    progress = loadProgress();
    activeSubjectId = courses[0]?.id ?? "";
    render();
    showToast(`${course.name} was deleted.`);
  } catch (error) {
    console.error("Could not delete this course.", error);
    showToast(error instanceof Error ? error.message : "The course could not be deleted.", true);
  }
}

function resetProgress() {
  const completed = getOverallCounts();
  if (completed.sections + completed.lectures === 0) {
    showToast("There is no saved progress to reset.");
    return;
  }
  if (!window.confirm("Reset all completed sections and lectures for every course?")) return;

  progress = {};
  persistProgress();
  render();
}

function updateProgressUI() {
  const subject = courses.find((course) => course.id === activeSubjectId);
  if (!subject) {
    const overall = getOverallCounts();
    document.querySelector("#sectionsCount").textContent = "0 / 0";
    document.querySelector("#lecturesCount").textContent = "0 / 0";
    document.querySelector("#coursePercent").textContent = "0%";
    document.querySelector("#courseCount").textContent = "0 of 0 items complete";
    document.querySelector("#courseProgressBar").style.width = "0%";
    document.querySelector("#overviewCourses").textContent = "0";
    document.querySelector("#courseTotal").textContent = "00";
    document.querySelector("#overviewSections").textContent = "0";
    document.querySelector("#overviewSectionsTotal").textContent = "0";
    document.querySelector("#overviewLectures").textContent = "0";
    document.querySelector("#overviewLecturesTotal").textContent = "0";
    document.querySelector("#overviewProgress").textContent = "0%";
    document.querySelector("#overallProgressBar").style.width = "0%";
    document.querySelector("#overallProgressBar").parentElement.setAttribute("aria-valuenow", "0");
    document.querySelector("#courseProgressBar").parentElement.setAttribute("aria-valuenow", "0");
    return;
  }
  const counts = getCounts(activeSubjectId);
  const overall = getOverallCounts();
  const totalDone = overall.sections + overall.lectures;
  const totalAvailable = overall.totalSections + overall.totalLectures;
  const overallPercent = totalAvailable === 0 ? 0 : Math.round((totalDone / totalAvailable) * 100);
  const navButton = courseNav.querySelector(`[data-subject="${activeSubjectId}"]`);

  document.querySelector("#sectionsCount").textContent = `${counts.sections} / ${subject.sectionCount}`;
  document.querySelector("#lecturesCount").textContent = `${counts.lectures} / ${subject.lectureCount}`;
  document.querySelector("#coursePercent").textContent = `${counts.percent}%`;
  document.querySelector("#courseCount").textContent = `${counts.total} of ${counts.totalItems} items complete`;
  document.querySelector("#courseProgressBar").style.width = `${counts.percent}%`;
  document.querySelector("#courseProgressBar").parentElement.setAttribute("aria-valuenow", String(counts.percent));
  document.querySelector("#overviewCourses").textContent = String(courses.length);
  document.querySelector("#courseTotal").textContent = String(courses.length).padStart(2, "0");
  document.querySelector("#overviewSections").textContent = String(overall.sections);
  document.querySelector("#overviewSectionsTotal").textContent = String(overall.totalSections);
  document.querySelector("#overviewLectures").textContent = String(overall.lectures);
  document.querySelector("#overviewLecturesTotal").textContent = String(overall.totalLectures);
  document.querySelector("#overviewProgress").textContent = `${overallPercent}%`;
  document.querySelector("#overallProgressBar").style.width = `${overallPercent}%`;
  document.querySelector("#overallProgressBar").parentElement.setAttribute("aria-valuenow", String(overallPercent));

  if (navButton) {
    navButton.querySelector(".course-mini-count").textContent = `${counts.total}/${counts.totalItems}`;
  }
}

function render() {
  const course = courses.find((item) => item.id === activeSubjectId) ?? courses[0];
  if (!course) {
    activeSubjectId = "";
    renderCourseNav();
    document.querySelector("#deleteCourseButton").disabled = true;
    sectionsList.replaceChildren(makeElement("li", "empty-plan", "No sections yet. Add a course to get started."));
    lecturesList.replaceChildren(makeElement("li", "empty-plan", "No lectures yet. Add a course to get started."));
    document.querySelector("#courseCode").textContent = "MY STUDY PLAN";
    document.querySelector("#courseTitle").textContent = "No courses yet";
    document.querySelector("#courseDescription").textContent = "Use Add course to create your first course.";
    document.querySelector("#courseEmblem").textContent = "+";
    updateProgressUI();
    return;
  }
  activeSubjectId = course.id;
  document.querySelector("#deleteCourseButton").disabled = false;

  renderCourseNav();
  document.querySelector("#courseCode").textContent = course.code;
  document.querySelector("#courseTitle").textContent = course.name;
  document.querySelector("#courseDescription").textContent = course.description;
  document.querySelector("#courseEmblem").textContent = course.icon;

  renderTaskList(sectionsList, course, "sections", "Section");
  renderTaskList(lecturesList, course, "lectures", "Lecture");
  updateProgressUI();
}

render();
