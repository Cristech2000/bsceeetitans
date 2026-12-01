// ECCU Engineering Exhibition 2026 — two-part assessment rubric.
// Original criteria and maximum marks are retained in full; no criterion is split or duplicated.
export const EVENT_METADATA = {
  organisation: "Engineering Club of Chuka University (ECCU)",
  eventName: "ECCU Engineering Exhibition 2026",
  theme: "Student Innovations for Real-World Solutions",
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
    key: "partA", code: "PART A", title: "Technical Report Assessment",
    stageLabel: "Phase 1 — Technical Report Assessment", maxMarks: 50,
    description: "Evaluates the technical report and the engineering substance evidenced in the submitted documentation. Assess each criterion using the evidence appropriate to the project's declared development stage.",
    criteria: [
{
        id: "c1",
        no: 1,
        title: "Structure and completeness",
        description: "The write-up is logically organised, with suitable sections and a clear sequence. Required information is present and easy to locate.",
        max: 2
      },
{
        id: "c2",
        no: 2,
        title: "Background research and existing solutions",
        description: "The submission demonstrates relevant background research, identifies comparable or existing solutions, and explains the context or gap addressed. Sources are credible and properly used.",
        max: 2
      },
{
        id: "c3",
        no: 3,
        title: "Problem statement and objectives",
        description: "The problem is clearly defined. Objectives are specific, relevant and consistent with the proposed project and its stated outcomes.",
        max: 3
      },
{
        id: "c4",
        no: 4,
        title: "Requirements and specifications",
        description: "Relevant functional requirements, design constraints, assumptions or performance specifications are identified. Where appropriate, requirements are measurable.",
        max: 2
      },
{
        id: "c5",
        no: 5,
        title: "Design methodology and approach",
        description: "The chosen method, design process or research approach is explained in a logical sequence. Important design choices and stages are identified.",
        max: 3
      },
{
        id: "c6",
        no: 6,
        title: "Engineering principles, calculations and analysis",
        description: "Relevant engineering concepts, calculations, models, equations, assumptions and technical reasoning are applied and explained accurately.",
        max: 3
      },
{
        id: "c7",
        no: 7,
        title: "Technical illustrations and diagrams",
        description: "Drawings, schematics, CAD models, circuit diagrams, flowcharts, system architecture or other illustrations are clear, labelled and relevant to the project.",
        max: 2
      },
{
        id: "c8",
        no: 8,
        title: "Testing, validation and supporting evidence",
        description: "Appropriate test methods, simulation, experiments, measurements or validation evidence are described. Evidence is sufficient for the project’s declared development stage.",
        max: 3
      },
{
        id: "c9",
        no: 9,
        title: "Results, analysis, discussion and limitations",
        description: "Findings are presented clearly and interpreted correctly. The discussion addresses trends, errors, challenges, limitations or unexpected outcomes where relevant.",
        max: 2
      },
{
        id: "c10",
        no: 10,
        title: "Conclusions and recommendations",
        description: "Conclusions follow from the evidence and address the objectives. Recommendations or next steps are realistic and relevant.",
        max: 2
      },
{
        id: "c11",
        no: 11,
        title: "References and acknowledgements",
        description: "Sources are cited consistently. Contributions, external assistance, borrowed materials or resources are acknowledged transparently.",
        max: 1
      },
{
        id: "c12",
        no: 12,
        title: "Project development record",
        description: "A logbook, timeline, design iterations, version history, experiment record or equivalent evidence shows how the work progressed and decisions were made.",
        max: 3
      },
{
        id: "c13",
        no: 13,
        title: "Technical writing quality and clarity",
        description: "Language is clear, precise and professional. Units, labels, tables and figures are used consistently; spelling and formatting do not obstruct understanding.",
        max: 2
      },
{
        id: "c14",
        no: 14,
        title: "Problem relevance and potential impact",
        description: "The project addresses a clearly identifiable need or challenge and offers a meaningful potential benefit to users, industry, the community or the environment.",
        max: 3
      },
{
        id: "c15",
        no: 15,
        title: "Application and mastery of engineering principles",
        description: "The project demonstrates accurate and sufficiently deep understanding of the relevant engineering, scientific, mathematical or computing principles.",
        max: 4
      },
{
        id: "c16",
        no: 16,
        title: "Design quality, architecture and system integration",
        description: "The design is coherent. Components, subsystems, interfaces and processes are appropriately selected and integrated; important trade-offs are considered.",
        max: 4
      },
{
        id: "c17",
        no: 17,
        title: "Innovation and originality",
        description: "The project demonstrates an original idea, a meaningful adaptation or a creative improvement to an existing solution. Claims of originality are credible and prior work is acknowledged.",
        max: 4
      },
{
        id: "c18",
        no: 18,
        title: "Technical soundness and selection of resources",
        description: "Components, materials, tools, algorithms, software and methods are suitable for the task, and their selection is supported by sound technical reasoning.",
        max: 3
      },
{
        id: "c19",
        no: 19,
        title: "Practicality, cost and maintainability",
        description: "The proposed solution is reasonably practical. Cost, resource use, maintenance, repairability or ease of use are considered where relevant.",
        max: 2
      }
    ]
  },
  partB: {
    key: "partB", code: "PART B", title: "Oral Presentation and Practical Demonstration",
    stageLabel: "Phase 2 — Oral Presentation and Practical Demonstration", maxMarks: 30,
    description: "Evaluates the participant's explanation, demonstration and technical defence, together with observable implementation, validation and responsible use. A physical prototype is not mandatory where appropriate technical evidence is available.",
    criteria: [
{
        id: "c1",
        no: 1,
        title: "Clarity and structure of presentation",
        description: "The explanation follows a logical sequence and communicates the project, its purpose and key features within the allocated time.",
        max: 1
      },
{
        id: "c2",
        no: 2,
        title: "Technical language and communication",
        description: "The participant uses appropriate technical terms and explains them clearly, without relying on jargon or reading directly from prepared material.",
        max: 1
      },
{
        id: "c3",
        no: 3,
        title: "Engagement and preparedness",
        description: "The participant is prepared, attentive and engaged with the judges. Confidence is considered only insofar as it supports clear communication.",
        max: 1
      },
{
        id: "c4",
        no: 4,
        title: "Use of demonstration and visual materials",
        description: "The participant uses the exhibit, poster, diagrams, software interface or other visual aids effectively to clarify the project.",
        max: 1
      },
{
        id: "c5",
        no: 5,
        title: "Team participation and role clarity",
        description: "For group projects, members contribute meaningfully and can explain their respective roles. Individual entries are assessed on the participant’s own explanation.",
        max: 1
      },
{
        id: "c6",
        no: 6,
        title: "Response to technical questions",
        description: "Answers are relevant, accurate and reasoned. The participant listens carefully, explains the basis of answers and acknowledges uncertainty where appropriate.",
        max: 2
      },
{
        id: "c7",
        no: 7,
        title: "Justification of engineering decisions",
        description: "The participant can explain and defend major choices involving design, components, materials, methods, software or technologies.",
        max: 2
      },
{
        id: "c8",
        no: 8,
        title: "Understanding of limitations and troubleshooting",
        description: "The participant recognises weaknesses, failures, risks and constraints, and can explain how these were investigated or addressed.",
        max: 2
      },
{
        id: "c9",
        no: 9,
        title: "Authenticity and ownership of the work",
        description: "The participant demonstrates genuine understanding of the work and clearly discloses external assistance, tools, sources and contributions.",
        max: 2
      },
{
        id: "c10",
        no: 10,
        title: "Future improvements and applications",
        description: "The participant identifies realistic improvements, further development, deployment or practical applications of the project.",
        max: 2
      },
{
        id: "c11",
        no: 11,
        title: "Functionality and performance against objectives",
        description: "The prototype, software, model or design performs against its stated objectives. Performance is demonstrated through operation, tests, calculations, simulation or other appropriate validation.",
        max: 4
      },
{
        id: "c12",
        no: 12,
        title: "Testing, verification and reliability",
        description: "The project has been tested or validated using suitable methods. Results support its claims, and repeatability, robustness, accuracy or reliability are considered where relevant.",
        max: 4
      },
{
        id: "c13",
        no: 13,
        title: "Safety, sustainability and ethical considerations",
        description: "Relevant safety risks, environmental impacts, responsible use, privacy, accessibility or ethical issues are identified and appropriately addressed.",
        max: 2
      },
{
        id: "c14",
        no: 14,
        title: "Workmanship and implementation quality",
        description: "Construction, fabrication, assembly, coding, interface design or other implementation is careful, functional and appropriately finished for the declared project stage.",
        max: 3
      },
{
        id: "c15",
        no: 15,
        title: "Scalability and future development",
        description: "The project has a credible path for further development, improvement, deployment or scaling, with realistic next steps identified.",
        max: 2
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
