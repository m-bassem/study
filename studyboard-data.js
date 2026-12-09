export const STUDY_PROGRESS_KEY = "studyboard-progress-v1";
export const COURSES_STORAGE_KEY = "studyboard-custom-courses-v1";
export const DELETED_COURSES_STORAGE_KEY = "studyboard-deleted-courses-v1";
export const WORKSPACE_STORAGE_KEY = "studyboard-workspace-v1";
export const MAX_COURSE_ITEMS = 1000;

export const DEFAULT_COURSES = [
  {
    id: "creative-thinking",
    name: "Creative Thinking",
    shortName: "Creative Thinking",
    code: "COURSE 01",
    icon: "✳",
    description: "Explore ideas, challenge assumptions, and build creative habits.",
    sectionCount: 12,
    lectureCount: 12,
  },
  {
    id: "parallel-processing",
    name: "Parallel Processing",
    shortName: "Parallel Processing",
    code: "COURSE 02",
    icon: "Ⅱ",
    description: "Keep your parallel processing sections and lectures in sync.",
    sectionCount: 12,
    lectureCount: 12,
  },
  {
    id: "multimedia",
    name: "Multimedia",
    shortName: "Multimedia",
    code: "COURSE 03",
    icon: "◈",
    description: "Track your multimedia course from the first section to the last lecture.",
    sectionCount: 12,
    lectureCount: 12,
  },
  {
    id: "programming-2",
    name: "Programming 2",
    shortName: "Programming 2",
    code: "COURSE 04",
    icon: "{ }",
    description: "Build steady momentum through Programming 2.",
    sectionCount: 12,
    lectureCount: 12,
  },
  {
    id: "web-technology",
    name: "Web Technology",
    shortName: "Web Technology",
    code: "COURSE 05",
    icon: "⌘",
    description: "Follow your Web Technology learning plan one item at a time.",
    sectionCount: 12,
    lectureCount: 12,
  },
  {
    id: "operations-research",
    name: "Operations Research (OR)",
    shortName: "Operations Research",
    code: "COURSE 06",
    icon: "∑",
    description: "Stay on top of every Operations Research section and lecture.",
    sectionCount: 12,
    lectureCount: 12,
  },
];

export function readCourses() {
  const customCourses = readCustomCourses();
  const deletedIds = readDeletedCourseIds();
  return [
    ...DEFAULT_COURSES.filter((course) => !deletedIds.has(course.id)),
    ...customCourses.map((course, index) => ({
      ...course,
      shortName: course.name,
      code: `COURSE ${String(index + 1 + DEFAULT_COURSES.filter((entry) => !deletedIds.has(entry.id)).length).padStart(2, "0")}`,
      icon: "✦",
      description: `${course.sectionCount} sections · ${course.lectureCount} lectures`,
    })),
  ];
}

export function addCustomCourse({ name, sectionCount, lectureCount }) {
  const normalizedName = typeof name === "string" ? name.trim() : "";
  if (!normalizedName || normalizedName.length > 60) {
    throw new TypeError("Course names must contain 1 to 60 characters.");
  }
  if (!isValidCount(sectionCount) || !isValidCount(lectureCount) || sectionCount + lectureCount === 0) {
    throw new TypeError(`Enter a whole number from 0 to ${MAX_COURSE_ITEMS} for each count, and make at least one count greater than zero.`);
  }

  const customCourses = readCustomCourses();
  const allNames = [
    ...DEFAULT_COURSES.map((course) => course.name),
    ...customCourses.map((course) => course.name),
  ];
  if (allNames.some((existingName) => existingName.toLocaleLowerCase() === normalizedName.toLocaleLowerCase())) {
    throw new TypeError("A course with that name already exists.");
  }

  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `custom-${crypto.randomUUID()}`
    : `custom-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const course = { id, name: normalizedName, sectionCount, lectureCount };
  const updatedCourses = [...customCourses, course];
  localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(updatedCourses));
  window.dispatchEvent(new CustomEvent("studyboard:courses-changed"));
  return course;
}

export function removeCourse(courseId) {
  const course = readCourses().find((item) => item.id === courseId);
  if (!course) throw new TypeError("The course could not be found.");

  if (courseId.startsWith("custom-")) {
    const customCourses = readCustomCourses();
    localStorage.setItem(
      COURSES_STORAGE_KEY,
      JSON.stringify(customCourses.filter((item) => item.id !== courseId)),
    );
  } else {
    const deletedIds = readDeletedCourseIds();
    deletedIds.add(courseId);
    localStorage.setItem(DELETED_COURSES_STORAGE_KEY, JSON.stringify(Array.from(deletedIds)));
  }

  const progressStored = localStorage.getItem(STUDY_PROGRESS_KEY);
  if (progressStored) {
    try {
      const progress = JSON.parse(progressStored);
      if (progress && typeof progress === "object" && !Array.isArray(progress)) {
        delete progress[courseId];
        localStorage.setItem(STUDY_PROGRESS_KEY, JSON.stringify(progress));
      }
    } catch (error) {
      console.error("Could not remove saved progress for the deleted course.", error);
    }
  }

  const planStored = localStorage.getItem(WORKSPACE_STORAGE_KEY);
  if (planStored) {
    try {
      const plannedItems = JSON.parse(planStored);
      if (Array.isArray(plannedItems)) {
        localStorage.setItem(
          WORKSPACE_STORAGE_KEY,
          JSON.stringify(plannedItems.filter((item) => item?.subjectId !== courseId)),
        );
      }
    } catch (error) {
      console.error("Could not remove saved workspace items for the deleted course.", error);
    }
  }

  window.dispatchEvent(new CustomEvent("studyboard:courses-changed"));
  window.dispatchEvent(new CustomEvent("studyboard:progress-changed"));
  return course;
}

export function readStudyProgress(courses = readCourses()) {
  const stored = localStorage.getItem(STUDY_PROGRESS_KEY);
  if (!stored) return {};

  const parsed = JSON.parse(stored);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("Saved study progress has an invalid format.");
  }

  return Object.fromEntries(courses.map((course) => {
    const savedCourse = parsed[course.id];
    return [
      course.id,
      {
        sections: normalizeChecks(savedCourse?.sections, course.sectionCount),
        lectures: normalizeChecks(savedCourse?.lectures, course.lectureCount),
      },
    ];
  }));
}

export function writeStudyProgress(progress) {
  localStorage.setItem(STUDY_PROGRESS_KEY, JSON.stringify(progress));
  window.dispatchEvent(new CustomEvent("studyboard:progress-changed"));
}

function readCustomCourses() {
  const stored = localStorage.getItem(COURSES_STORAGE_KEY);
  if (!stored) return [];

  const parsed = JSON.parse(stored);
  if (!Array.isArray(parsed)) {
    throw new TypeError("Saved custom courses have an invalid format.");
  }

  const names = new Set(DEFAULT_COURSES.map((course) => course.name.toLocaleLowerCase()));
  const ids = new Set(DEFAULT_COURSES.map((course) => course.id));
  return parsed.map((course) => {
    if (!course || typeof course.id !== "string" || !course.id.startsWith("custom-")
        || typeof course.name !== "string" || !course.name.trim() || course.name.trim().length > 60
        || !isValidCount(course.sectionCount) || !isValidCount(course.lectureCount)
        || course.sectionCount + course.lectureCount === 0
        || ids.has(course.id) || names.has(course.name.trim().toLocaleLowerCase())) {
      throw new TypeError("A saved custom course has invalid or duplicate details.");
    }

    ids.add(course.id);
    names.add(course.name.trim().toLocaleLowerCase());
    return {
      id: course.id,
      name: course.name.trim(),
      sectionCount: course.sectionCount,
      lectureCount: course.lectureCount,
    };
  });
}

function readDeletedCourseIds() {
  const stored = localStorage.getItem(DELETED_COURSES_STORAGE_KEY);
  if (!stored) return new Set();

  const parsed = JSON.parse(stored);
  if (!Array.isArray(parsed)) {
    throw new TypeError("Saved deleted-course data has an invalid format.");
  }
  return new Set(parsed.filter((id) => typeof id === "string"));
}

function isValidCount(count) {
  return Number.isInteger(count) && count >= 0 && count <= MAX_COURSE_ITEMS;
}

function normalizeChecks(value, itemCount) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).filter(([itemId, checked]) => {
      const match = /^item-(\d+)$/.exec(itemId);
      if (!match) return false;
      const number = Number(match[1]);
      return number >= 1 && number <= itemCount && checked === true;
    }),
  );
}
