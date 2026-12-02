// ECCU Engineering Exhibition 2026 — revised two-part assessment rubric.
// Rubric version 3. Existing evaluation records under /evaluations and
// /evaluationsV2 are retained; new submissions use /evaluationsV3.
export const RUBRIC_VERSION = "ECCU-2026-RUBRIC-V3-2026-12-01";

export const EVENT_METADATA = {
  organisation: "Engineering Club of Chuka University (ECCU)",
  eventName: "ECCU Engineering Exhibition 2026",
  theme: "Powering the Future Through Innovation and Sustainable Engineering",
  eventDate: "Friday, 4 December 2026",
  venue: "BSL001, Chuka University",
  totalMaxMarks: 80
};

export const DEVELOPMENT_STAGES = [
  "Implemented prototype/system",
  "Developed design supported by calculations, CAD, modelling or simulation",
  "Research/investigation supported by appropriate technical evidence"
];

export const PERFORMANCE_SCALE = [
  { level: "0 — Not demonstrated", guidance: "No relevant evidence, or the criterion is not addressed.", evidence: "Absent, unsupported or not presented." },
  { level: "Limited", guidance: "Weak, incomplete or materially inaccurate.", evidence: "Major gaps; little convincing evidence." },
  { level: "Satisfactory", guidance: "Meets the basic expectation but has notable gaps.", evidence: "Some relevant evidence; partial explanation or validation." },
  { level: "Good", guidance: "Strong and mostly complete, with minor weaknesses.", evidence: "Clear, appropriate and well-supported work." },
  { level: "Excellent", guidance: "Comprehensive, convincing and technically strong.", evidence: "Well-justified, coherent evidence that fully meets the criterion." }
];

export const RUBRIC = {
  partA: {
    key: "partA",
    code: "PART A",
    title: "Technical Report Assessment",
    stageLabel: "Phase 1 — Technical Report Assessment",
    maxMarks: 50,
    description: "Evaluates the submitted technical report and the engineering substance evidenced in the documentation. Assess evidence appropriate to the project's declared development stage.",
    criteria: [
      {
        id: "a1", no: 1,
        title: "Report Structure, Completeness and Technical Writing",
        description: "The report is logically organised, complete and professionally presented. Language, formatting, units, labels, tables and figures are clear and consistent.",
        max: 4
      },
      {
        id: "a2", no: 2,
        title: "Background Research, Problem Understanding, Objectives, Impact and Sustainability",
        description: "The report establishes the project context through relevant background research and existing solutions, clearly defines the problem and objectives, and explains the project's relevance, potential impact and sustainability considerations.",
        max: 8
      },
      {
        id: "a3", no: 3,
        title: "Requirements and Specifications",
        description: "Relevant functional requirements, design constraints, assumptions and performance specifications are identified. Where appropriate, requirements are measurable and linked to the project objectives.",
        max: 2
      },
      {
        id: "a4", no: 4,
        title: "Design Methodology, Engineering Principles and Calculations",
        description: "The chosen design, research or development methodology is explained in a logical sequence. Relevant engineering, scientific, mathematical or computing principles, calculations, models and technical reasoning are correctly applied and justified.",
        max: 10
      },
      {
        id: "a5", no: 5,
        title: "Design Quality, Architecture, Integration and Technical Illustrations",
        description: "The design is coherent and appropriately structured. Components, subsystems, interfaces and processes are suitably integrated, and drawings, schematics, CAD models, circuit diagrams, flowcharts or other illustrations are clear and relevant.",
        max: 6
      },
      {
        id: "a6", no: 6,
        title: "Innovation and Originality",
        description: "The project demonstrates an original idea, meaningful adaptation or creative improvement to an existing solution. Claims of originality are credible and prior work is acknowledged.",
        max: 4
      },
      {
        id: "a7", no: 7,
        title: "Technical Soundness and Selection of Resources",
        description: "Components, materials, tools, algorithms, software and methods are suitable for the task, and their selection is supported by sound technical reasoning.",
        max: 3
      },
      {
        id: "a8", no: 8,
        title: "Feasibility, Cost and Maintainability",
        description: "The proposed solution is reasonably practical. Cost, resource requirements, maintenance, repairability, usability and implementation constraints are considered where relevant.",
        max: 2
      },
      {
        id: "a9", no: 9,
        title: "Testing, Validation and Supporting Evidence",
        description: "Appropriate test methods, experiments, measurements, simulations or other validation approaches are described. Supporting evidence is sufficient for the project's declared development stage.",
        max: 3
      },
      {
        id: "a10", no: 10,
        title: "Results, Discussion, Limitations and Recommendations for Improvement",
        description: "Findings are presented and interpreted clearly. The report discusses challenges, errors, limitations or unexpected outcomes and gives realistic recommendations or next steps supported by the evidence.",
        max: 4
      },
      {
        id: "a11", no: 11,
        title: "Project Development Record",
        description: "A logbook, timeline, design iterations, version history, experiment record or equivalent evidence shows how the work progressed and how important decisions were made.",
        max: 3
      },
      {
        id: "a12", no: 12,
        title: "References and Acknowledgements",
        description: "Sources are cited consistently. Contributions, external assistance, borrowed materials, tools and other resources are acknowledged transparently.",
        max: 1
      }
    ]
  },
  partB: {
    key: "partB",
    code: "PART B",
    title: "Oral Presentation and Practical Demonstration",
    stageLabel: "Phase 2 — Oral Presentation and Practical Demonstration",
    maxMarks: 30,
    description: "Evaluates the team's understanding, explanation, technical defence and demonstration during the exhibition. A physical prototype is not mandatory where suitable software, simulation, design, research or other technical evidence is available.",
    criteria: [
      {
        id: "b1", no: 1,
        title: "Theme and Problem Understanding",
        description: "The team understands the problem being addressed, its context and objectives, and can explain how the project relates to the exhibition theme, 'Powering the Future Through Innovation and Sustainable Engineering', where relevant.",
        max: 4
      },
      {
        id: "b2", no: 2,
        title: "Design and Methodology",
        description: "The team can clearly explain its design approach, methods and major engineering decisions, and justify why the selected approach is appropriate.",
        max: 4
      },
      {
        id: "b3", no: 3,
        title: "Technical Functionality",
        description: "The prototype, software, model, design or proposed solution performs against its stated objectives. Functionality is demonstrated through operation or appropriate technical evidence such as calculations, simulation or validation.",
        max: 5.5
      },
      {
        id: "b4", no: 4,
        title: "Innovation and Creativity",
        description: "The team explains what is innovative or creative about the project and demonstrates the originality or meaningful improvement offered by the solution.",
        max: 3.5
      },
      {
        id: "b5", no: 5,
        title: "Impact and Sustainability",
        description: "The team explains the project's relevance, intended beneficiaries and likely social, economic or environmental impact, including sustainability considerations where applicable.",
        max: 3.5
      },
      {
        id: "b6", no: 6,
        title: "Testing and Results",
        description: "The team explains the tests, verification or validation carried out, presents results clearly and responds appropriately to questions about performance, reliability and limitations.",
        max: 4
      },
      {
        id: "b7", no: 7,
        title: "Team Understanding",
        description: "Team members demonstrate genuine understanding of the work and can explain their respective roles and contributions. Individual entries are assessed on the participant's own understanding.",
        max: 2
      },
      {
        id: "b8", no: 8,
        title: "Presentation Skills",
        description: "The presentation is clear, organised and engaging, uses visual or demonstration materials effectively, communicates technical information understandably and respects the allocated time.",
        max: 3.5
      }
    ]
  }
};

export function isValidCriterionScore(val, max) {
  if (val === "" || val === null || val === undefined) return false;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > max) return false;
  return Math.abs(num * 2 - Math.round(num * 2)) < 1e-6;
}
