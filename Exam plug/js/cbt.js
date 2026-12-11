const $ = (id) => document.getElementById(id);

const supabaseClient = window.examplugSupabase;

/* ==========================================
   EXAM STATE
========================================== */

let questions = [];
let currentIndex = 0;
let answers = {};
let markedForReview = new Set();

let remainingSeconds = 0;
let timerInterval = null;

let submitted = false;
let examStarted = false;
let isLoading = false;
let isSubmitting = false;

let selectedSubject = "";
let selectedSubjectId = "";
let selectedExamType = "";
let selectedDuration = 0;
let selectedYear = "";

let selectedExamMode = "single";
let selectedSubjectIds = [];
let availableSubjects = [];

let currentAttemptId = null;
let finalResult = null;

const EXAM_YEARS = Array.from(
  { length: 26 },
  (_, index) => 2001 + index
);

/* ==========================================
   GENERAL HELPERS
========================================== */

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

function getSubjectName(row) {
  const possibleFields = [
    "name",
    "subject_name",
    "title",
    "subject"
  ];

  for (const field of possibleFields) {
    if (typeof row[field] === "string" && row[field].trim()) {
      return row[field].trim();
    }
  }

  return "";
}

function getFriendlyError(error) {
  const message = String(
    error?.message || error || ""
  );

  if (
    message.toLowerCase().includes("not approved") ||
    message.toLowerCase().includes("approved student")
  ) {
    return "Your student account is awaiting approval. Please contact the ExamPlug administrator.";
  }

  if (
    message.toLowerCase().includes("not enough") ||
    message.toLowerCase().includes("required:")
  ) {
    return "There are not enough approved questions for this selection yet. Please try another subject, examination type or year.";
  }

  if (
    message.toLowerCase().includes("sign in") ||
    message.toLowerCase().includes("authentication")
  ) {
    return "Your session may have expired. Please log in again.";
  }

  if (
    message.toLowerCase().includes("already been submitted")
  ) {
    return "This examination has already been submitted.";
  }

  if (
    message.toLowerCase().includes("failed to fetch") ||
    message.toLowerCase().includes("network")
  ) {
    return "A connection problem occurred. Check your internet and try again.";
  }

  return message || "Something went wrong. Please try again.";
}

function showSetupError(message) {
  const element = $("setupError");

  if (!element) return;

  element.textContent = message;
  element.hidden = false;
}

function hideSetupError() {
  const element = $("setupError");

  if (!element) return;

  element.textContent = "";
  element.hidden = true;
}

/* ==========================================
   LOAD SUBJECTS FROM SUPABASE
========================================== */

async function loadSubjects() {
  const subjectSelect = $("subjectSelect");

  if (!subjectSelect) return;

  const { data, error } = await supabaseClient
    .from("subjects")
    .select("*");

  if (error) {
    console.error("Subject loading error:", error);

    showSetupError(
      "We couldn't load the available subjects. Please refresh the page."
    );

    return;
  }

  if (!Array.isArray(data) || data.length === 0) {
    showSetupError(
      "No subjects are currently available. Please contact the administrator."
    );

    return;
  }

  const subjects = data
    .map((row) => ({
      id: row.id,
      name: getSubjectName(row)
    }))
    .filter((subject) => subject.id && subject.name)
    .sort((a, b) => a.name.localeCompare(b.name));

  availableSubjects = subjects;

  if (subjects.length === 0) {
    showSetupError(
      "The subject list could not be read. Please check the subjects table."
    );

    return;
  }

  subjectSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Choose a subject";

  subjectSelect.appendChild(placeholder);

  subjects.forEach((subject) => {
    const option = document.createElement("option");

    option.value = subject.name;
    option.textContent = subject.name;
    option.dataset.subjectId = subject.id;

    subjectSelect.appendChild(option);
  });

// Populate the four JAMB Combo subject selectors
const comboSelectIds = [
  "comboSubject1",
  "comboSubject2",
  "comboSubject3",
  "comboSubject4"
];

comboSelectIds.forEach((selectId, index) => {
  const comboSelect = $(selectId);

  if (!comboSelect) return;

  comboSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = `Select subject ${index + 1}`;

  comboSelect.appendChild(placeholder);

  subjects.forEach((subject) => {
    const option = document.createElement("option");

    option.value = subject.id;
    option.textContent = subject.name;
    option.dataset.subjectName = subject.name;

    comboSelect.appendChild(option);
  });
});

  hideSetupError();
}

function renderExamSubjectSelectors() {
  const examType = normalizeName($("examTypeSelect")?.value || "");
  const subjectField = $("subjectSelect")?.closest(".setup-field");
  const comboField = $("comboSubjectsField");
  const selectorTypes = ["jamb", "waec", "neco"];
  const count = examType === "jamb" ? 4 : 1;
  const usesDynamicSelectors = selectorTypes.includes(examType);

  if (subjectField) subjectField.hidden = usesDynamicSelectors;
  if (comboField) comboField.hidden = !usesDynamicSelectors;

  ["comboSubject1", "comboSubject2", "comboSubject3", "comboSubject4"]
    .forEach((id) => {
      const legacySelect = $(id);
      if (legacySelect) legacySelect.hidden = true;
    });

  if (!comboField || !usesDynamicSelectors) return;

  let wrapper = $("examSubjectSelectors");
  if (!wrapper) {
    wrapper = document.createElement("div");
    wrapper.id = "examSubjectSelectors";
    wrapper.className = "exam-subject-selectors";
    comboField.appendChild(wrapper);
  }

  wrapper.replaceChildren();

  for (let index = 0; index < count; index++) {
    const label = document.createElement("label");
    label.className = "setup-field";
    label.htmlFor = `examSubject${index + 1}`;
    label.textContent = examType === "jamb"
      ? `JAMB subject ${index + 1}`
      : `${examType.toUpperCase()} subject`;

    const select = document.createElement("select");
    select.id = `examSubject${index + 1}`;
    select.required = true;

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose a subject";
    select.appendChild(placeholder);

    availableSubjects.forEach((subject) => {
      const option = document.createElement("option");
      option.value = subject.id;
      option.textContent = subject.name;
      option.dataset.subjectName = subject.name;
      select.appendChild(option);
    });

    select.addEventListener("change", updateYearSelector);
    label.appendChild(select);
    wrapper.appendChild(label);
  }
}

/* ==========================================
   EXAM YEAR SELECTOR
========================================== */
function updateYearSelector() {
  const yearField = $("yearField");
  const yearSelect = $("yearSelect");
  const setupNote = $("setupNote");
  const examType = $("examTypeSelect").value;
  const examMode = $("examModeSelect")?.value || "single";
  const subject = $("subjectSelect").value;
  const examTypeName = normalizeName(examType);

  if (!yearField || !yearSelect) return;

  yearSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Choose examination year";

  yearSelect.appendChild(placeholder);

  const isCombo = examMode === "jamb-combo" || examTypeName === "jamb";

  if (isCombo) {
    const comboSelectIds = examTypeName === "jamb"
      ? ["examSubject1", "examSubject2", "examSubject3", "examSubject4"]
      : ["comboSubject1", "comboSubject2", "comboSubject3", "comboSubject4"];

    const selectedSubjects = comboSelectIds
      .map((id) => $(id)?.value)
      .filter(Boolean);

    const allFourSelected = selectedSubjects.length === 4;

    const uniqueSubjects =
      new Set(selectedSubjects).size === 4;

    if (
      examTypeName !== "jamb" ||
      !allFourSelected ||
      !uniqueSubjects
    ) {
      yearField.hidden = true;
      yearSelect.required = false;

      if (setupNote) {
        setupNote.textContent =
          normalizeName(examType) !== "jamb"
            ? "JAMB Combo Mode is only available for JAMB."
            : "Choose four different subjects to continue.";
      }

      return;
    }
  } else if (["waec", "neco"].includes(examTypeName)) {
    const selected = $("examSubject1")?.value;
    if (!selected) {
      yearField.hidden = true;
      yearSelect.required = false;
      if (setupNote) setupNote.textContent = `Choose a ${examType.toUpperCase()} subject to continue.`;
      return;
    }
  } else if (!subject || !examType) {
    yearField.hidden = true;
    yearSelect.required = false;

    if (setupNote) {
      setupNote.textContent =
        "Choose a subject and examination type to continue.";
    }

    return;
  }

  yearField.hidden = false;
  yearSelect.required = true;

  EXAM_YEARS.forEach((year) => {
    const option = document.createElement("option");

    option.value = String(year);
    option.textContent = String(year);

    yearSelect.appendChild(option);
  });

  if (setupNote) {
    setupNote.textContent = isCombo
      ? "JAMB: choose four different subjects and an examination year."
      : ["waec", "neco"].includes(examTypeName)
        ? `${examType}: select an examination year.`
        : `${examType} ${subject}: select an examination year.`;
  }
}

/* ==========================================
   EXAM SETUP
========================================== */


function handleExamSetup(event) {
  event.preventDefault();

  hideSetupError();

  const examMode =
    $("examModeSelect")?.value || "single";

  const subjectSelect = $("subjectSelect");
  const examType = $("examTypeSelect").value;
  const durationValue = $("durationInput").value.trim();
  const duration = Number(durationValue);
  const year = $("yearSelect").value;

  // Validate examination type
  if (
    !["JAMB", "WAEC", "NECO", "PRACTICE"].includes(examType)
  ) {
    showSetupError("Please select a valid examination type.");
    return;
  }

  // Validate duration
  if (
    durationValue === "" ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 300
  ) {
    showSetupError(
      "Enter a valid duration between 1 and 300 minutes."
    );
    return;
  }

  // Validate examination year
  if (!year || !EXAM_YEARS.includes(Number(year))) {
    showSetupError("Please select a valid examination year.");
    return;
  }

  const examTypeName = normalizeName(examType);

  // JAMB requires four distinct subjects and uses the existing combo RPC.
  if (examTypeName === "jamb" || examMode === "jamb-combo") {
    if (examType !== "JAMB") {
      showSetupError(
        "JAMB Combo Mode is only available for JAMB."
      );
      return;
    }

    const comboSelectIds = examTypeName === "jamb"
      ? ["examSubject1", "examSubject2", "examSubject3", "examSubject4"]
      : ["comboSubject1", "comboSubject2", "comboSubject3", "comboSubject4"];

    const comboOptions = comboSelectIds.map(
      (id) => $(id)?.selectedOptions[0]
    );

    const subjectIds = comboOptions.map(
      (option) => option?.value || ""
    );

    if (subjectIds.some((id) => !id)) {
      showSetupError(
        "Please select all four subjects."
      );
      return;
    }

    if (new Set(subjectIds).size !== 4) {
      showSetupError(
        "Please select four different subjects."
      );
      return;
    }

    selectedExamMode = "jamb-combo";
    selectedSubjectIds = subjectIds;

    selectedSubject = "4-Subject Combo";
    selectedSubjectId = "";
    selectedExamType = examType;
    selectedDuration = 120;
    selectedYear = year;

    startExam();
    return;
  }

  // WAEC and NECO each require one dynamically selected subject.
  if (["waec", "neco"].includes(examTypeName)) {
    const selectedOption = $("examSubject1")?.selectedOptions[0];
    const subjectId = selectedOption?.value || "";
    const subjectName = selectedOption?.dataset?.subjectName || "";

    if (!subjectId || !subjectName) {
      showSetupError(`Please select one ${examType} subject.`);
      return;
    }

    selectedExamMode = "single";
    selectedSubjectIds = [];
    selectedSubject = subjectName;
    selectedSubjectId = subjectId;
    selectedExamType = examType;
    selectedDuration = duration;
    selectedYear = year;
    startExam();
    return;
  }

  // SINGLE SUBJECT MODE (practice/custom examination)
  const selectedOption =
    subjectSelect.options[subjectSelect.selectedIndex];

  const subjectId =
    selectedOption?.dataset?.subjectId || "";

  if (!subjectSelect.value || !subjectId) {
    showSetupError("Please select a valid subject.");
    return;
  }

  selectedExamMode = "single";
  selectedSubjectIds = [];

  selectedSubject = subjectSelect.value;
  selectedSubjectId = subjectId;
  selectedExamType = examType;
  selectedDuration = duration;
  selectedYear = year;

  startExam();
}

/* ==========================================
   NORMALIZE SUPABASE QUESTION
========================================== */

function normalizeOptions(rawOptions) {
  if (!rawOptions) {
    throw new Error("A question is missing its answer options.");
  }

  let options = rawOptions;

  if (typeof options === "string") {
    try {
      options = JSON.parse(options);
    } catch {
      throw new Error("A question contains invalid options.");
    }
  }

  const normalized = {};

  if (Array.isArray(options)) {
    options.forEach((option, index) => {
      if (index > 3) return;

      const letter = ["A", "B", "C", "D"][index];

      normalized[letter] =
        typeof option === "object" && option !== null
          ? String(option.text ?? option.value ?? "")
          : String(option);
    });
  } else if (typeof options === "object") {
    ["A", "B", "C", "D"].forEach((letter) => {
      const value =
        options[letter] ??
        options[letter.toLowerCase()];

      if (value !== undefined && value !== null) {
        normalized[letter] =
          typeof value === "object"
            ? String(value.text ?? value.value ?? "")
            : String(value);
      }
    });
  }

  if (
    ["A", "B", "C", "D"].some(
      (letter) => !normalized[letter]
    )
  ) {
    throw new Error(
      "A question does not contain all four answer options."
    );
  }

  return normalized;
}


function normalizeQuestion(row, index) {
  if (!row || typeof row !== "object") {
    throw new Error(
      `Question ${index + 1} has an invalid format.`
    );
  }

  const questionText =
    row.question_text ??
    row.question ??
    row.text ??
    "";

  if (!String(questionText).trim()) {
    throw new Error(
      `Question ${index + 1} has no question text.`
    );
  }

  return {
    id: String(row.question_id ?? row.id),
    text: String(questionText),
    options: normalizeOptions(row.options),
    topic: String(row.topic ?? ""),
    source: String(row.source ?? ""),
    subjectId: row.subject_id
      ? String(row.subject_id)
      : "",
    subjectName: String(row.subject_name ?? "")
  };
}



async function loadJambComboQuestions(subjectIds, year) {
  const { data, error } = await supabaseClient.rpc(
    "examplug_start_jamb_combo",
    {
      p_subject_ids: subjectIds,
      p_exam_year: Number(year)
    }
  );

  if (error) throw error;

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(
      "JAMB Combo could not load the examination questions."
    );
  }

  const attemptId = data[0].attempt_id;

  if (
    !attemptId ||
    data.some((row) => row.attempt_id !== attemptId)
  ) {
    throw new Error(
      "The combined examination session is invalid."
    );
  }

  const loadedQuestions = data.map(
    (row, index) => normalizeQuestion(row, index)
  );

  if (
    loadedQuestions.some(
      (question) =>
        !question.subjectId || !question.subjectName
    )
  ) {
    throw new Error(
      "Some questions are missing their subject information."
    );
  }

  const englishQuestionCount = loadedQuestions.filter(
    (question) => normalizeName(question.subjectName) === "english"
  ).length;

  if (englishQuestionCount !== 40) {
    throw new Error(
      `JAMB English must contain exactly 40 questions. ${englishQuestionCount} English questions were returned.`
    );
  }

  return {
    attemptId,
    questions: loadedQuestions
  };
}

/* ==========================================
   START CBT THROUGH SUPABASE
========================================== */

async function loadQuestionBank(subjectId, examType, year) {
  const { data, error } = await supabaseClient.rpc(
    "examplug_start_cbt_for_year",
    {
      p_subject_id: subjectId,
      p_exam_type: examType,
      p_exam_year: Number(year)
    }
  );

  if (error) throw error;

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(
      "No questions were returned for this examination."
    );
  }

  const attemptId = data[0].attempt_id;

  if (!attemptId) {
    throw new Error(
      "The examination session could not be created."
    );
  }

  if (data.some((row) => row.attempt_id !== attemptId)) {
    throw new Error(
      "The returned examination session is invalid."
    );
  }

  const loadedQuestions = data.map(
    (row, index) => normalizeQuestion(row, index)
  );

  const expectedCount =
    normalizeName(subjectId) ===
    "299555f3a94648b38694871d0eafc333"
      ? 40
      : 30;

  if (loadedQuestions.length !== expectedCount) {
    throw new Error(
      `The examination returned ${loadedQuestions.length} questions instead of the required ${expectedCount}.`
    );
  }

  return {
    attemptId,
    questions: loadedQuestions
  };
}

/* ==========================================
   START EXAM INTERFACE
========================================== */

async function startExam() {
  if (isLoading) return;

  isLoading = true;

  const startButton = $("examSetupForm")?.querySelector('button[type="submit"]');

  if (startButton) {
    startButton.disabled = true;
    startButton.textContent = "Loading...";
  }

  let result;
  let comboSubjectNames = [];

  try {
    if (selectedExamMode === "jamb-combo") {
      const comboSelectIds = [
        "examSubject1",
        "examSubject2",
        "examSubject3",
        "examSubject4"
      ].filter((id) => $(id));

      if (comboSelectIds.length === 0) {
        const legacyIds = [
          "comboSubject1",
          "comboSubject2",
          "comboSubject3",
          "comboSubject4"
        ];

        comboSubjectNames = legacyIds.map(
          (id) => $(id)?.selectedOptions[0]?.textContent || ""
        ).filter(Boolean);
      } else {
        comboSubjectNames = comboSelectIds.map(
          (id) => $(id)?.selectedOptions[0]?.textContent || ""
        ).filter(Boolean);
      }

      result = await loadJambComboQuestions(
        selectedSubjectIds,
        selectedYear
      );
    } else {
      result = await loadQuestionBank(
        selectedSubjectId,
        selectedExamType,
        selectedYear
      );
    }

    currentAttemptId = result.attemptId;
    questions = result.questions;

    currentIndex = 0;
    answers = {};
    markedForReview = new Set();

    submitted = false;
    examStarted = true;
    finalResult = null;

    remainingSeconds = selectedDuration * 60;

    $("examSetup").hidden = true;
    $("examInterface").hidden = false;

    $("examTitle").textContent =
      selectedExamMode === "jamb-combo"
        ? "JAMB 4-Subject Combo CBT"
        : `${selectedExamType} ${selectedSubject} CBT`;

    $("selectedSubjectLabel").textContent =
      selectedExamMode === "jamb-combo"
        ? `Subjects: ${comboSubjectNames.join(", ")}`
        : `Subject: ${selectedSubject}`;

    $("selectedExamTypeLabel").textContent =
      `Exam: ${selectedExamType}`;

    $("selectedDurationLabel").textContent =
      `Duration: ${selectedDuration} minutes`;

    $("selectedYearLabel").textContent =
      `Year: ${selectedYear}`;

    renderQuestion();
    renderNavigator();
    updateSummary();
    updateTimerDisplay();
    startTimer();
  } catch (error) {
    console.error("ExamPlug CBT start error:", error);
    showSetupError(getFriendlyError(error));
  } finally {
    isLoading = false;

    if (startButton) {
      startButton.disabled = false;
      startButton.textContent = "Start Exam";
    }
  }
}


/* ==========================================
   QUESTION IMAGE DISPLAY
   ==========================================
   The current start function does not return
   image fields. This helper remains available
   for future image-enabled question data.
========================================== */

function renderQuestionImage(question) {
  const container = $("questionImageContainer");
  const imageElement = $("questionImage");
  const captionElement = $("questionImageCaption");

  if (!container || !imageElement || !captionElement) {
    return;
  }

  if (!question.image) {
    container.hidden = true;
    imageElement.removeAttribute("src");
    captionElement.textContent = "";
    return;
  }

  imageElement.alt = question.image.alt || "";
  imageElement.src = question.image.src;
  captionElement.textContent = question.image.caption || "";

  container.hidden = false;
}

/* ==========================================
   RENDER QUESTION
========================================== */

function renderQuestion() {
  const question = questions[currentIndex];

  if (!question) return;

  $("questionNumber").textContent =
    `Question ${currentIndex + 1} of ${questions.length}`;

  $("progressText").textContent =
    `${currentIndex + 1} of ${questions.length}`;

  $("questionText").textContent = question.text;

  const questionSubject = $("questionSubject");

if (questionSubject) {
  questionSubject.textContent =
    question.subjectName || "";

  questionSubject.hidden =
    selectedExamMode !== "jamb-combo";
}

  renderQuestionImage(question);

  const progress =
    ((currentIndex + 1) / questions.length) * 100;

  $("progressFill").style.width = `${progress}%`;

  const optionsList = $("optionsList");
  optionsList.replaceChildren();

  Object.entries(question.options).forEach(([key, value]) => {
    const label = document.createElement("label");

    label.className = "option-item";

    if (answers[question.id] === key) {
      label.classList.add("selected");
    }

    const radio = document.createElement("input");

    radio.type = "radio";
    radio.name = "examAnswer";
    radio.value = key;
    radio.checked = answers[question.id] === key;

    radio.addEventListener("change", () => {
      if (submitted) return;

      answers[question.id] = key;

      renderQuestion();
      renderNavigator();
      updateSummary();
    });

    const letter = document.createElement("span");

    letter.className = "option-letter";
    letter.textContent = key;

    const answerText = document.createElement("span");

    answerText.className = "option-text";
    answerText.textContent = value;

    label.append(radio, letter, answerText);
    optionsList.appendChild(label);
  });

  $("previousBtn").disabled = currentIndex === 0;

  $("nextBtn").disabled =
    currentIndex === questions.length - 1;

  $("reviewBtn").textContent =
    markedForReview.has(question.id)
      ? "Remove review mark"
      : "Mark for review";
}

/* ==========================================
   QUESTION NAVIGATOR
========================================== */

function renderNavigator() {
  const grid = $("questionGrid");

  grid.replaceChildren();

  questions.forEach((question, index) => {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = String(index + 1);
    button.className = "question-number";

    if (answers[question.id]) {
      button.classList.add("answered");
    }

    if (markedForReview.has(question.id)) {
      button.classList.add("marked");
    }

    if (index === currentIndex) {
      button.classList.add("active");
    }

    button.addEventListener("click", () => {
      if (submitted) return;

      currentIndex = index;

      renderQuestion();
      renderNavigator();
    });

    grid.appendChild(button);
  });
}

/* ==========================================
   QUESTION NAVIGATION
========================================== */

function nextQuestion() {
  if (
    !submitted &&
    currentIndex < questions.length - 1
  ) {
    currentIndex++;

    renderQuestion();
    renderNavigator();
  }
}

function previousQuestion() {
  if (!submitted && currentIndex > 0) {
    currentIndex--;

    renderQuestion();
    renderNavigator();
  }
}

/* ==========================================
   MARK FOR REVIEW
========================================== */

function toggleReview() {
  if (submitted) return;

  const question = questions[currentIndex];

  if (!question) return;

  if (markedForReview.has(question.id)) {
    markedForReview.delete(question.id);
  } else {
    markedForReview.add(question.id);
  }

  renderQuestion();
  renderNavigator();
  updateSummary();
}

/* ==========================================
   EXAM SUMMARY
========================================== */

function updateSummary() {
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = questions.length - answeredCount;

  $("summaryAnswered").textContent = answeredCount;
  $("summaryUnanswered").textContent = unansweredCount;
  $("summaryReview").textContent = markedForReview.size;

  $("answeredText").textContent =
    `${answeredCount} answered`;
}

/* ==========================================
   TIMER
========================================== */

function startTimer() {
  clearInterval(timerInterval);

  timerInterval = setInterval(() => {
    if (submitted) {
      clearInterval(timerInterval);
      return;
    }

    remainingSeconds--;

    updateTimerDisplay();

    if (remainingSeconds <= 0) {
      clearInterval(timerInterval);
      submitExam(true);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  $("timer").textContent =
    `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  $("timer").classList.toggle(
    "timer-warning",
    remainingSeconds <= 60
  );
}

/* ==========================================
   SUBMIT CONFIRMATION MODAL
========================================== */

function openSubmitModal() {
  if (submitted || isSubmitting) return;

  $("submitModal").hidden = false;
}

function closeSubmitModal() {
  $("submitModal").hidden = true;
}

/* ==========================================
   PREPARE ANSWERS FOR SUPABASE
========================================== */

function prepareAnswersForSubmission() {
  return questions.map((question) => ({
    question_id: question.id,
    selected_answer: answers[question.id] || null
  }));
}

/* ==========================================
   SUBMIT CBT THROUGH SUPABASE
========================================== */

async function submitExam(autoSubmitted = false) {
  if (submitted || isSubmitting || !currentAttemptId) {
    return;
  }

  isSubmitting = true;

  clearInterval(timerInterval);

  const confirmButton = $("confirmSubmit");

  if (confirmButton) {
    confirmButton.disabled = true;
    confirmButton.textContent = "Submitting...";
  }

  try {
    const submission = prepareAnswersForSubmission();

    const { data, error } = await supabaseClient.rpc(
      "examplug_submit_cbt",
      {
        p_attempt_id: currentAttemptId,
        p_answers: submission
      }
    );

    if (error) throw error;

    const result = Array.isArray(data) ? data[0] : data;

    if (!result) {
      throw new Error(
        "The examination result could not be retrieved."
      );
    }

    finalResult = result;
    submitted = true;
    examStarted = false;

    $("submitModal").hidden = true;

    displayResult(result, autoSubmitted);

  } catch (error) {

    console.error("ExamPlug submission error:", error);

    isSubmitting = false;

    if (confirmButton) {
      confirmButton.disabled = false;
      confirmButton.textContent = "Confirm Submission";
    }

    showSubmissionError(
      getFriendlyError(error)
    );

    return;
  }

  isSubmitting = false;
}

/* ==========================================
   SUBMISSION ERROR
========================================== */

function showSubmissionError(message) {
  const resultMessage = $("resultMessage");

  if (resultMessage) {
    resultMessage.textContent = message;
  }

  const modal = $("submitModal");

  if (modal) {
    modal.hidden = false;
  }
}

/* ==========================================
   DISPLAY OFFICIAL RESULT
========================================== */

function displayResult(result, autoSubmitted) {
  const totalQuestions = Math.max(
    0,
    Number(result.total_questions) || questions.length
  );
  const correctAnswers = Math.min(
    totalQuestions,
    Math.max(0, Number(result.correct_answers) || 0)
  );
  const answeredCount = Math.min(
    totalQuestions,
    Object.keys(answers).length
  );
  const wrongCount = Math.max(0, answeredCount - correctAnswers);
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);
  const percentage = Number(result.score_percentage);

  let assessment;

  if (!Number.isFinite(percentage)) {
    assessment = "Your score percentage was unavailable.";
  } else if (percentage >= 80) {
    assessment = "Excellent performance. You demonstrated a strong understanding of the material.";
  } else if (percentage >= 60) {
    assessment = "Good performance. Review the questions you missed to strengthen your understanding.";
  } else if (percentage >= 40) {
    assessment = "You have a developing understanding. Focus your revision on the topics covered in this exam.";
  } else {
    assessment = "More revision is recommended. Review the subject material and practise similar questions.";
  }

  $("finalScore").textContent =
    `${Number.isFinite(percentage) ? percentage : 0}%`;

  $("correctCount").textContent =
    correctAnswers;

  $("wrongCount").textContent = wrongCount;

  $("finalAnswered").textContent = answeredCount;

  const submissionMessage = autoSubmitted
    ? "Time is up. Your examination has been submitted."
    : "Your examination has been submitted successfully.";

  $("resultMessage").textContent =
    `${submissionMessage} ${assessment} You answered ${answeredCount} of ${totalQuestions} questions: ${correctAnswers} correct, ${wrongCount} incorrect, and ${unansweredCount} unanswered.`;

  $("resultOverlay").hidden = false;
}

/* ==========================================
   ANSWER REVIEW
   ==========================================
   Correct answers are not sent to the browser.
   This section therefore displays the student's
   own selected answers without revealing keys.
========================================== */

function showCorrections() {
  const reviewList = $("reviewAnswersList");

  reviewList.replaceChildren();

  questions.forEach((question, index) => {
    const selectedAnswer = answers[question.id] || null;

    const card = document.createElement("article");

    card.className = "review-question";

    // Display subject name in JAMB Combo Mode
    if (
      selectedExamMode === "jamb-combo" &&
      question.subjectName
    ) {
      const subjectLabel = document.createElement("p");

      subjectLabel.className = "question-subject";
      subjectLabel.textContent = question.subjectName;

      card.appendChild(subjectLabel);
    }

    const heading = document.createElement("h3");

    heading.textContent =
      `Question ${index + 1}: ${question.text}`;

    const selected = document.createElement("p");

    selected.textContent =
      `Your answer: ${
        selectedAnswer
          ? `${selectedAnswer}. ${question.options[selectedAnswer]}`
          : "Not answered"
      }`;

    card.append(heading, selected);

    reviewList.appendChild(card);
  });

  $("reviewOverlay").hidden = false;
}


/* ==========================================
   EXIT EXAM
========================================== */

function confirmExit() {
  if (submitted) {
    window.location.href = "student-dashboard.html";
    return;
  }

  const shouldExit = window.confirm(
    "Are you sure you want to leave this examination? Your progress may be lost."
  );

  if (shouldExit) {
    clearInterval(timerInterval);

    window.location.href = "student-dashboard.html";
  }
}

/* ==========================================
   INITIALIZE CBT
========================================== */

async function initExam() {
  if (!supabaseClient) {
    showSetupError(
      "The ExamPlug connection could not start. Please refresh the page."
    );

    return;
  }

  const { data, error } =
    await supabaseClient.auth.getSession();

  if (error || !data?.session) {
    window.location.replace("../login.html");
    return;
  }

  $("examSetupForm").addEventListener(
    "submit",
    handleExamSetup
  );

const examModeSelect = $("examModeSelect");
const comboSubjectsField = $("comboSubjectsField");
const subjectField = $("subjectSelect")?.closest(".setup-field");

examModeSelect?.addEventListener("change", () => {
  const isCombo = examModeSelect.value === "jamb-combo";

console.log("Selected mode:", examModeSelect.value);
console.log("Combo container:", comboSubjectsField);
console.log("Combo mode active:", isCombo);

  if (comboSubjectsField) {
    comboSubjectsField.hidden = !isCombo;
  }

  if (subjectField) {
    subjectField.hidden = isCombo;
  }

  updateYearSelector();
});

  $("subjectSelect").addEventListener(
    "change",
    updateYearSelector
  );

  [
  "comboSubject1",
  "comboSubject2",
  "comboSubject3",
  "comboSubject4"
].forEach((id) => {
  $(id)?.addEventListener("change", updateYearSelector);
});

  $("examTypeSelect").addEventListener(
    "change",
    updateYearSelector
  );

  $("nextBtn").addEventListener(
    "click",
    nextQuestion
  );

  $("previousBtn").addEventListener(
    "click",
    previousQuestion
  );

  $("reviewBtn").addEventListener(
    "click",
    toggleReview
  );

  $("submitBtn").addEventListener(
    "click",
    openSubmitModal
  );

  $("cancelSubmit").addEventListener(
    "click",
    closeSubmitModal
  );

  $("confirmSubmit").addEventListener(
    "click",
    () => submitExam(false)
  );

  $("reviewAnswersBtn").addEventListener(
    "click",
    showCorrections
  );

  $("closeReviewBtn").addEventListener(
    "click",
    closeCorrections
  );

  $("exitBtn")?.addEventListener(
    "click",
    confirmExit
  );

  await loadSubjects();

  updateYearSelector();
}

document.addEventListener(
  "DOMContentLoaded",
  initExam
);
