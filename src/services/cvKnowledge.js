/**
 * CV Knowledge Base — structured resume data + smart question answerer.
 *
 * Stores all of AJAI's CV data and provides an intelligent
 * answerQuestion() function that pattern-matches common job
 * application questions and returns appropriate answers.
 */

// ═══════════════════════════════════════════════════════
// STRUCTURED RESUME DATA
// ═══════════════════════════════════════════════════════

const CV = {
  // ── Personal Info ─────────────────────────────────
  fullName: 'AJAI',
  firstName: 'Ajai',
  lastName: 'A',
  email: 'aajay1118@gmail.com',
  phone: '+917092466027',
  phoneFormatted: '+91 70924 66027',
  location: 'Chennai, Tamil Nadu',
  hometown: 'Nagercoil',
  city: 'Chennai',
  state: 'Tamil Nadu',
  country: 'India',
  pincode: '600044',
  linkedin: 'https://www.linkedin.com/in/ajai-a-409464372',
  github: 'https://github.com/Ajay176854',
  website: 'https://github.com/Ajay176854',
  gender: 'Male',
  languages: ['English', 'Tamil', 'Hindi'],
  nationality: 'Indian',
  willingToRelocate: true,
  workAuthorization: 'Indian Citizen',
  needsSponsorship: false,
  noticePeriod: 'Immediate',
  noticePeriodDays: 0,
  expectedCTC: '3.5 LPA',
  currentCTC: '2 LPA',
  dateOfBirth: '25-02-2004',

  // ── Professional Summary ──────────────────────────
  title: 'AI / ML Engineer',
  headline: 'AI / ML Engineer • Python • LLMs & RAG • AI Agents',
  summary:
    'AI Developer with hands-on production experience building LLM-powered applications, ' +
    'Retrieval-Augmented Generation (RAG) pipelines, and multi-agent AI systems. ' +
    'Skilled in Python, vector search, and end-to-end SaaS delivery — from model integration to ' +
    'deployed, user-facing dashboards. Comfortable owning a feature from prototype to production, ' +
    'with a track record of shipping live tools (not just notebooks).',

  // ── Experience ────────────────────────────────────
  totalExperienceYears: 1,
  currentCompany: 'INFINITETECHAI',
  currentRole: 'AI Developer',
  currentLocation: 'Chennai',
  experience: [
    {
      title: 'AI Developer',
      company: 'INFINITETECHAI',
      location: 'Chennai',
      from: 'Dec-2025',
      to: 'July-2026',
      current: true,
      description: [
        'Building AI-powered SaaS applications, automation systems, and enterprise AI solutions used in real business workflows.',
        'Applied ML algorithms to real-time B2B and B2C sales data for fraud prediction and anomaly detection, processing a full month of transaction data per analysis cycle.',
        'Designed a 9+ agent AI system that automates task assignment across a company hierarchy (CEO → Manager → TL → Employee), replacing a fully manual workflow.',
        'Collaborating cross-functionally to deliver scalable AI solutions for production business use cases.',
      ],
    },
  ],

  // ── Skills ────────────────────────────────────────
  skills: {
    genai: ['LLMs', 'Retrieval-Augmented Generation (RAG)', 'AI Agents', 'Multi-Model Agent Routing', 'Prompt Engineering'],
    programming: ['Python', 'SQL'],
    ml: ['Machine Learning', 'Deep Learning', 'TensorFlow', 'CNN', 'Computer Vision (OpenCV)', 'Scikit-learn'],
    data: ['Pandas', 'NumPy', 'Matplotlib', 'Seaborn'],
    visualization: ['Power BI', 'Excel'],
    deployment: ['Streamlit', 'Vercel', 'Render', 'SaaS Product Development'],
    databases: ['MySQL', 'PostgreSQL', 'SQL'],
    tools: ['Git', 'GitHub', 'Jupyter Notebook'],
  },

  allSkills: [
    'Python', 'SQL', 'Machine Learning', 'Deep Learning', 'TensorFlow', 'CNN',
    'Computer Vision', 'OpenCV', 'Scikit-learn', 'LLMs', 'RAG',
    'Retrieval-Augmented Generation', 'AI Agents', 'Multi-Model Agent Routing',
    'Prompt Engineering', 'Pandas', 'NumPy', 'Matplotlib', 'Seaborn',
    'Power BI', 'Excel', 'Streamlit', 'Vercel', 'Render', 'SaaS',
    'MySQL', 'PostgreSQL', 'Git', 'GitHub', 'Jupyter Notebook',
    'NLP', 'Artificial Intelligence', 'Data Science', 'Data Analysis',
  ],

  skillsString: 'Python, SQL, Machine Learning, Deep Learning, TensorFlow, LLMs, RAG, AI Agents, Prompt Engineering, OpenCV, Scikit-learn, Pandas, NumPy, Streamlit, Power BI, MySQL, PostgreSQL, Git',

  // ── Projects ──────────────────────────────────────
  projects: [
    {
      name: 'Amazon Sales SaaS Platform',
      description: 'Built an ML-driven SaaS platform that analyzes B2B and B2C Amazon sales data (Excel-based, one month of transactions per cycle) to run fraud prediction and anomaly detection in near real time. Automated BI dashboards and reporting on top of the fraud-detection pipeline for ongoing sales tracking.',
      stack: 'Python, Machine Learning, Analytics, SaaS, Web Development',
    },
    {
      name: 'StartRoom — Multi-Model AI Agent',
      description: 'Built a multi-agent AI system (9+ interacting AI agents) that automates work assignment across a company hierarchy — CEO to Manager to Team Lead to Employee — replacing a manual task-distribution process. Agents interpret natural-language instructions to auto-assign tasks and schedule meetings, with agent-to-agent coordination for a smoother workflow handoff.',
      stack: 'Python, LLMs, Multi-Agent Systems, NLP',
    },
    {
      name: 'Autonomous Visual AI Assistant',
      description: 'Built an OCR-powered AI assistant combining OpenCV, LLMs, RAG, and Streamlit for image understanding and document analysis. Achieved ~90% query-processing accuracy on test documents.',
      stack: 'Python, OpenCV, LLMs, RAG, Streamlit, OCR',
    },
  ],

  // ── Education ─────────────────────────────────────
  education: [
    {
      degree: 'B.Tech',
      field: 'Artificial Intelligence & Data Science',
      institution: 'Dhaanish Ahmed College of Engineering',
      cgpa: '7.7',
      year: '2025',
    },
  ],

  highestDegree: 'B.Tech in Artificial Intelligence & Data Science',
  university: 'Dhaanish Ahmed College of Engineering',
  cgpa: '7.7',
  graduationYear: '2025',

  // ── Certifications ────────────────────────────────
  certifications: [
    { name: 'Data Analyst Certification', institution: 'Besant Technology', period: 'Sep 2024 – Mar 2025' },
    { name: 'Artificial Intelligence & Machine Learning', institution: 'AISECT', period: 'Sep 2025 – Dec 2025' },
  ],
};

// ═══════════════════════════════════════════════════════
// SMART QUESTION ANSWERER
// ═══════════════════════════════════════════════════════

/**
 * Pattern → answer mappings.
 * Each entry: { patterns: [regex], answer: string | function }
 */
const QA_RULES = [
  // ── Name ──────────────────────────────────────────
  {
    patterns: [/full\s*name/i, /your\s*name/i, /first\s*name.*last/i, /candidate\s*name/i, /applicant\s*name/i],
    answer: CV.fullName,
  },
  {
    patterns: [/first\s*name/i, /given\s*name/i],
    answer: CV.firstName,
  },
  {
    patterns: [/last\s*name/i, /sur\s*name/i, /family\s*name/i],
    answer: CV.lastName || CV.firstName,
  },

  // ── Contact ───────────────────────────────────────
  {
    patterns: [/email/i, /e-mail/i, /mail\s*id/i],
    answer: CV.email,
  },
  {
    patterns: [/phone/i, /mobile/i, /contact\s*number/i, /cell/i, /telephone/i, /whatsapp/i],
    answer: CV.phone,
  },

  // ── Location ──────────────────────────────────────
  {
    patterns: [/city/i, /current\s*city/i],
    answer: CV.city,
  },
  {
    patterns: [/state/i, /province/i],
    answer: CV.state,
  },
  {
    patterns: [/country/i],
    answer: CV.country,
  },
  {
    patterns: [/location/i, /address/i, /where.*located/i, /current\s*location/i, /home\s*town/i],
    answer: CV.location,
  },
  {
    patterns: [/pin\s*code/i, /zip\s*code/i, /postal/i],
    answer: CV.pincode,
  },

  // ── Links ─────────────────────────────────────────
  {
    patterns: [/linkedin/i],
    answer: CV.linkedin,
  },
  {
    patterns: [/github/i, /git\s*hub/i],
    answer: CV.github,
  },
  {
    patterns: [/portfolio/i, /website/i, /personal\s*site/i, /blog/i],
    answer: CV.github,
  },

  // ── Experience ────────────────────────────────────
  {
    patterns: [/total.*experience/i, /years?\s*of\s*experience/i, /how\s*many\s*years/i, /experience\s*in\s*years/i, /work\s*experience/i, /relevant\s*experience/i],
    answer: String(CV.totalExperienceYears),
  },
  {
    patterns: [/current\s*company/i, /present\s*company/i, /employer/i, /current\s*employer/i, /company\s*name/i, /organization/i, /where.*work/i],
    answer: CV.currentCompany,
  },
  {
    patterns: [/current\s*(job\s*)?title/i, /current\s*role/i, /designation/i, /position/i, /job\s*title/i, /current\s*designation/i],
    answer: CV.currentRole,
  },
  {
    patterns: [/current\s*ctc/i, /present\s*salary/i, /current\s*salary/i, /current\s*compensation/i, /annual\s*salary/i],
    answer: CV.currentCTC,
  },
  {
    patterns: [/expected\s*ctc/i, /expected\s*salary/i, /salary\s*expect/i, /desired\s*salary/i, /desired\s*ctc/i, /compensation\s*expect/i],
    answer: CV.expectedCTC,
  },

  // ── Notice Period ─────────────────────────────────
  {
    patterns: [/notice\s*period/i, /how\s*soon.*join/i, /when.*join/i, /earliest.*join/i, /availability/i, /join.*date/i, /start\s*date/i],
    answer: CV.noticePeriod,
  },

  // ── Education ─────────────────────────────────────
  {
    patterns: [/highest.*degree/i, /qualification/i, /education/i, /degree/i, /academic/i],
    answer: CV.highestDegree,
  },
  {
    patterns: [/university/i, /college/i, /institution/i, /school/i],
    answer: CV.university,
  },
  {
    patterns: [/cgpa/i, /gpa/i, /percentage/i, /grade/i, /marks/i, /score/i],
    answer: CV.cgpa,
  },
  {
    patterns: [/graduation\s*year/i, /year.*graduat/i, /passing\s*year/i, /pass.*out.*year/i, /batch/i],
    answer: CV.graduationYear,
  },

  // ── Skills ────────────────────────────────────────
  {
    patterns: [/skills/i, /technical\s*skills/i, /key\s*skills/i, /core\s*competenc/i, /expertise/i],
    answer: CV.skillsString,
  },

  // ── Relocation / Work Auth ────────────────────────
  {
    patterns: [/relocat/i, /willing.*move/i, /open.*relocation/i],
    answer: 'Yes',
  },
  {
    patterns: [/work\s*authori/i, /legally.*work/i, /eligible.*work/i, /right.*work/i, /permit/i],
    answer: 'Yes',
  },
  {
    patterns: [/sponsor/i, /visa\s*sponsor/i, /need.*visa/i, /require.*visa/i, /immigration/i],
    answer: 'No',
  },
  {
    patterns: [/national/i, /citizenship/i],
    answer: CV.nationality,
  },

  // ── Gender / Personal ─────────────────────────────
  {
    patterns: [/gender/i, /sex/i],
    answer: CV.gender,
  },
  {
    patterns: [/language/i, /speak/i],
    answer: CV.languages.join(', '),
  },
  {
    patterns: [/date.*birth/i, /dob/i, /birthday/i],
    answer: CV.dateOfBirth || 'Prefer not to say',
  },
  {
    patterns: [/marital/i, /married/i],
    answer: 'Single',
  },

  // ── Cover Letter / Motivation ─────────────────────
  {
    patterns: [/cover\s*letter/i, /why.*interest/i, /why.*apply/i, /why.*join/i, /motivation/i, /about\s*yourself/i, /tell\s*us\s*about/i, /introduce/i, /describe\s*yourself/i, /summary/i, /brief.*about/i, /profile\s*summary/i],
    answer: CV.summary,
  },

  // ── Strength / Why hire ───────────────────────────
  {
    patterns: [/strength/i, /why.*hire/i, /what.*bring/i, /value.*add/i],
    answer: 'I bring hands-on production experience in building AI/ML-powered applications, from LLM pipelines to deployed SaaS products. I have shipped real systems used in business workflows, not just notebooks — including a 9+ agent AI system and fraud detection platforms.',
  },

  // ── Certification ─────────────────────────────────
  {
    patterns: [/certif/i],
    answer: CV.certifications.map((c) => `${c.name} — ${c.institution}`).join(', '),
  },

  // ── Specific tech experience ──────────────────────
  {
    patterns: [/python/i],
    answer: 'Yes, I have strong proficiency in Python. I use it daily for building AI/ML applications, data analysis, and automation.',
  },
  {
    patterns: [/machine\s*learn/i, /\bml\b/i],
    answer: 'Yes, I have experience with Machine Learning including Deep Learning, TensorFlow, CNN, Scikit-learn, fraud prediction, and anomaly detection.',
  },
  {
    patterns: [/\bai\b|artificial\s*intelligence/i],
    answer: 'Yes, I am an AI Developer currently building LLM-powered applications, RAG pipelines, multi-agent AI systems, and production AI solutions.',
  },
  {
    patterns: [/deep\s*learn/i, /neural\s*network/i, /tensorflow/i],
    answer: 'Yes, I have experience with Deep Learning, TensorFlow, and CNN architectures for computer vision and other applications.',
  },
  {
    patterns: [/llm|large\s*language\s*model/i, /\brag\b|retrieval.*augment/i, /\bgpt\b|chatgpt|openai/i],
    answer: 'Yes, I have hands-on production experience building LLM-powered applications, RAG pipelines, and prompt engineering for enterprise AI solutions.',
  },
  {
    patterns: [/computer\s*vision|opencv|image/i],
    answer: 'Yes, I have experience with Computer Vision using OpenCV, including building an OCR-powered AI assistant with ~90% accuracy.',
  },
  {
    patterns: [/sql|database|mysql|postgres/i],
    answer: 'Yes, I am proficient in SQL and have experience with MySQL and PostgreSQL databases.',
  },
  {
    patterns: [/power\s*bi|excel|dashboard|visualization/i],
    answer: 'Yes, I have experience with Power BI and Excel for data visualization and automated BI dashboards.',
  },
  {
    patterns: [/streamlit|deploy|saas/i],
    answer: 'Yes, I have built and deployed SaaS applications using Streamlit, Vercel, and Render.',
  },
  {
    patterns: [/git|version\s*control/i],
    answer: 'Yes, I am proficient with Git and GitHub for version control and collaboration.',
  },
  {
    patterns: [/data\s*analy/i, /data\s*scien/i],
    answer: 'Yes, I have a B.Tech in AI & Data Science and hands-on experience with data analysis using Pandas, NumPy, Matplotlib, and Seaborn.',
  },
  {
    patterns: [/nlp|natural\s*language/i, /text/i],
    answer: 'Yes, I have experience with NLP through building LLM applications, RAG pipelines, and multi-agent AI systems that interpret natural language instructions.',
  },

  // ── Availability / Shift ──────────────────────────
  {
    patterns: [/shift/i, /night\s*shift/i, /rotational/i, /flexible.*hours/i],
    answer: 'Yes',
  },
  {
    patterns: [/remote/i, /work\s*from\s*home/i, /wfh/i, /hybrid/i],
    answer: 'Yes, I am open to remote, hybrid, and on-site work.',
  },
  {
    patterns: [/travel/i, /willing.*travel/i],
    answer: 'Yes',
  },

  // ── Disability / Veteran / Diversity ──────────────
  {
    patterns: [/disability/i, /differently\s*abled/i, /handicap/i, /pwd/i],
    answer: 'No',
  },
  {
    patterns: [/veteran/i, /military/i, /armed\s*forces/i, /ex-?service/i],
    answer: 'No',
  },

  // ── Background check ─────────────────────────────
  {
    patterns: [/background\s*check/i, /criminal/i, /drug\s*test/i, /verification/i],
    answer: 'Yes, I consent.',
  },

  // ── References ────────────────────────────────────
  {
    patterns: [/reference/i, /referral/i, /referred\s*by/i],
    answer: 'Available upon request',
  },
];

/**
 * Answer a job application question using CV data.
 * Returns the best matching answer, or a fallback.
 *
 * @param {string} questionText - The question/label text
 * @returns {string} The answer
 */
function answerQuestion(questionText) {
  if (!questionText || typeof questionText !== 'string') {
    return '';
  }

  const q = questionText.trim().toLowerCase();

  // Try each QA rule
  for (const rule of QA_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(q)) {
        return typeof rule.answer === 'function' ? rule.answer(q) : rule.answer;
      }
    }
  }

  // ── Fallback: number-like questions ───────────────
  if (/how\s*many|number\s*of|count/i.test(q) && /year/i.test(q)) {
    return String(CV.totalExperienceYears);
  }

  // ── Fallback: yes/no questions ────────────────────
  if (/^(are\s*you|do\s*you|have\s*you|can\s*you|will\s*you|would\s*you|is\s*it)/i.test(q)) {
    // Default to "Yes" for most yes/no questions
    return 'Yes';
  }

  // ── Fallback: "describe" or "explain" questions ───
  if (/describe|explain|tell\s*us|elaborate|detail|write\s*about/i.test(q)) {
    return CV.summary;
  }

  // ── Ultimate fallback ─────────────────────────────
  return 'N/A';
}

/**
 * Try to answer a question with specific options (for radio/select/checkbox).
 * Returns the best option index or -1 if unsure.
 *
 * @param {string} questionText - The question
 * @param {string[]} options - Available options
 * @returns {number} Index of best option, or -1
 */
function pickBestOption(questionText, options) {
  if (!options || options.length === 0) return -1;

  const q = questionText.toLowerCase();
  const opts = options.map((o) => o.toLowerCase());

  // ── Yes/No questions — prefer Yes ─────────────────
  const yesIdx = opts.findIndex((o) => /^yes/i.test(o.trim()));
  const noIdx = opts.findIndex((o) => /^no/i.test(o.trim()));

  // Questions where answer is "No"
  if (/sponsor|visa|disability|veteran|criminal|handicap|pwd|gap.*employment/i.test(q)) {
    if (noIdx >= 0) return noIdx;
  }

  // Questions where answer is "Yes"
  if (/relocat|willing|authori|eligible|legal|consent|agree|accept|open\s*to|available|flexible|confirm/i.test(q)) {
    if (yesIdx >= 0) return yesIdx;
  }

  // Default: prefer "Yes" for yes/no
  if (yesIdx >= 0 && noIdx >= 0) {
    return yesIdx;
  }

  // ── Gender question ───────────────────────────────
  if (/gender|sex/i.test(q)) {
    const maleIdx = opts.findIndex((o) => /\bmale\b/i.test(o) && !/female/i.test(o));
    if (maleIdx >= 0) return maleIdx;
  }

  // ── Experience level ──────────────────────────────
  if (/experience\s*level|seniority/i.test(q)) {
    const entryIdx = opts.findIndex((o) => /entry|junior|associate|fresher|0-?1|0-?2|1-?2/i.test(o));
    if (entryIdx >= 0) return entryIdx;
  }

  // ── Education level ───────────────────────────────
  if (/education|degree|qualification/i.test(q)) {
    const btechIdx = opts.findIndex((o) => /b\.?tech|bachelor|undergraduate|ug/i.test(o));
    if (btechIdx >= 0) return btechIdx;
  }

  // ── Job type preference ───────────────────────────
  if (/job\s*type|employment\s*type|work\s*type/i.test(q)) {
    const fullTimeIdx = opts.findIndex((o) => /full[\s-]?time/i.test(o));
    if (fullTimeIdx >= 0) return fullTimeIdx;
  }

  // ── Notice period ─────────────────────────────────
  if (/notice|join/i.test(q)) {
    const immediateIdx = opts.findIndex((o) => /immediate|0|asap|right\s*away|within.*week/i.test(o));
    if (immediateIdx >= 0) return immediateIdx;
    // Pick the shortest notice
    return 0;
  }

  // Default: pick first option
  return 0;
}

module.exports = {
  CV,
  answerQuestion,
  pickBestOption,
};
