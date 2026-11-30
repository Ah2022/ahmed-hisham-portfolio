import { automationTools, type AutomationTool } from "./portfolio";
export interface WorkflowNode {
  title: string;
  description: string;
  input: string;
  output: string;
  technology: string;
  benefit: string;
  useCase: string;
}
export interface AutomationWorkflow {
  id: string;
  name: string;
  color: string;
  summary: string;
  status: string;
  resources?: Pick<AutomationTool, "repository" | "guides">;
  nodes: WorkflowNode[];
}
type Step = [string, string, string, string, string, string];
function workflow(
  id: string,
  useCase: string,
  steps: Step[]
): AutomationWorkflow {
  const tool = automationTools.find(t => t.id === id)!;
  return {
    id,
    name: tool.name,
    color: tool.color,
    summary: tool.summary,
    status: tool.host,
    resources: tool,
    nodes: steps.map(
      ([title, description, input, output, technology, benefit]) => ({
        title,
        description,
        input,
        output,
        technology,
        benefit,
        useCase,
      })
    ),
  };
}
export const automationWorkflows: AutomationWorkflow[] = [
  workflow(
    "clashresolveai",
    "Example: review a floor’s pipe and duct crossings, then assign the confirmed issues.",
    [
      [
        "Full Scan",
        "Choose a level, categories and loaded links for a coordination scan. Review the workload estimate before starting.",
        "Revit elements and linked model context",
        "Element records with bounds and system tags",
        "C# · .NET 4.8 · Revit API",
        "Keeps a coordination finding tied to the original element.",
      ],
      [
        "Spatial Hash Grid",
        "Partition the service zone into spatial cells to find nearby candidate pairs before detailed checks.",
        "Element bounds and configured tolerances",
        "Nearby candidate element pairs",
        "C# · spatial hash index · JSON tolerance rules",
        "Avoids testing every element against every other element.",
      ],
      [
        "Confirm and Group",
        "Confirm hard clashes by solid intersection, then group related conflicts for review.",
        "Detected pairs, system tags and locations",
        "Grouped coordination issues",
        "C# · rule-based grouping",
        "Helps an engineer review one service-routing problem as a whole.",
      ],
      [
        "Dashboard Review",
        "Inspect a saved Full Scan in 2D or 3D, assign an owner and due date, and record the decision.",
        "Grouped findings and status updates",
        "Queryable issue records and review history",
        "SQLite · C#",
        "Supports traceable follow-up rather than scattered screenshots.",
      ],
      [
        "BCF 2.1 Exchange",
        "Package coordination topics for exchange with other BCF-compatible review tools.",
        "Issue metadata and available viewpoints",
        "BCF issue exchange records",
        "BCF 2.1 · XML · ZIP",
        "Makes review topics portable between coordination environments.",
      ],
      [
        "Local Clash Radar",
        "In a separate workflow, Live Monitor checks a selected, added or edited host element and shows nearby clashes in Clash Radar.",
        "Selected or changed host elements and nearby geometry",
        "Local Radar results and optional CSV",
        "Revit 2024 add-in · C#",
        "Check a routing change immediately. Run Full Scan again to refresh the saved Dashboard results.",
      ],
    ]
  ),
  workflow(
    "bim-engine",
    "Example: review a duct crossing, move the duct in Revit, then repeat the original scan.",
    [
      [
        "Model Extraction",
        "Read element data once into a reusable analysis dataset.",
        "Model elements and parameters",
        "Cached element dataset",
        "pyRevit · Revit API",
        "Limits repeated model reads across checks.",
      ],
      [
        "Octree Candidates",
        "Index geometry hierarchically to narrow the set of potentially conflicting pairs.",
        "Element bounding geometry",
        "Spatial candidate pairs",
        "C# · octree index",
        "Focuses geometry checks on nearby elements.",
      ],
      [
        "Solid Intersections",
        "Check candidate solids for physical intersection, beyond bounding-box overlap.",
        "Candidate element solids",
        "Hard-clash geometry findings",
        "C# · Revit geometry API",
        "Separates broad-phase candidates from hard clashes.",
      ],
      [
        "Issue Records",
        "Store findings with element references for subsequent review.",
        "Geometry findings and element identities",
        "Searchable coordination records",
        "SQLite",
        "Preserves context across repeated scans.",
      ],
      [
        "Inspect and Triage",
        "Inspect the element pair in plan, 3D and section. Add a note, assign the issue or mark it reviewed.",
        "Issue records and model references",
        "Selected issue and contextual model view",
        "WPF · C# · Revit API",
        "Reduces the effort needed to locate a finding.",
      ],
      [
        "Rescan the Same Scope",
        "A complete rescan resolves an issue that has disappeared. A persistent clash recurs, and a previously resolved clash reopens if it returns.",
        "Updated model and the original scan scope",
        "New, recurring, resolved and reopened findings",
        "pyRevit · SQLite",
        "Keeps findings outside the scanned scope available for their own review.",
      ],
    ]
  ),
  workflow(
    "plumbing-engine",
    "Riverside Clinical Pavilion, a fictional hospital used in the published walkthrough.",
    [
      [
        "Model & Design Inputs",
        "Collect system data and design assumptions for plumbing calculations.",
        "Fixtures, system data and engineering assumptions",
        "Calculation input dataset",
        "Python · pyRevit exchange",
        "Makes model quantities available for a structured review.",
      ],
      [
        "Rule Selection",
        "Select the applicable rule dataset before running a calculation.",
        "Project basis and available rule datasets",
        "Selected rule context",
        "Python · SQLite rule data",
        "Keeps the calculation basis explicit; this explorer does not certify compliance.",
      ],
      [
        "System Sizing",
        "Evaluate water, drainage, vent and storm sizing from the supplied inputs.",
        "Input dataset and chosen rules",
        "Sizing results and exceptions",
        "Python calculation routines",
        "Highlights where an engineer must review system sizing.",
      ],
      [
        "Compare Supply Options",
        "Compare a 30 m direct supply with a break tank and 45 m pump discharge. The upper ward rises 25 m above the inlet and the path loses 5.68 m.",
        "Identical pipes and demands, with 12 m required at the ward",
        "Residual head of −0.68 m on direct supply and 14.32 m on pumped supply",
        "Python · network pressure calculation",
        "Shows which supply option meets the upper ward’s pressure requirement.",
      ],
      [
        "QA/QC Dashboard",
        "Expose calculation results and rule-check findings for engineering review.",
        "Sizing results and exceptions",
        "Reviewable QA/QC findings",
        "Python · SQLite",
        "Makes exceptions visible before producing a report.",
      ],
      [
        "Reports & Model Exchange",
        "Produce calculation reports and exchange reviewed data with the model workflow.",
        "Reviewed calculation results",
        "Calculation reports and model exchange data",
        "Python · pyRevit",
        "Connects engineering review with model documentation.",
      ],
    ]
  ),
  {
    id: "revit-model-auditor",
    name: "Revit Model Auditor",
    color: "#fbbf24",
    status: "Prototype concept · proposed workflow",
    summary:
      "A proposed quality gate for model health, parameter completeness and delivery readiness.",
    nodes: [
      {
        title: "Model Snapshot",
        description:
          "Capture a read-only audit scope without altering the model.",
        input: "Selected model and delivery scope",
        output: "Audit snapshot",
        technology: "Proposed: Revit API · C#",
        benefit: "Defines exactly what the audit would cover.",
        useCase:
          "Proposed pre-delivery check for a healthcare model; no deployed auditor is claimed.",
      },
      {
        title: "Parameter Checks",
        description:
          "Compare required fields against a project-specific checklist.",
        input: "Element parameters and required-field rules",
        output: "Missing or inconsistent parameter findings",
        technology: "Proposed: JSON rules · C#",
        benefit: "Makes incomplete delivery data easier to find.",
        useCase: "Proposed review of plumbing system tags before SMC delivery.",
      },
      {
        title: "Model Health",
        description:
          "Review warnings and naming consistency against agreed criteria.",
        input: "Model warnings, views and naming rules",
        output: "Prioritised model-health findings",
        technology: "Proposed: Revit API",
        benefit: "Helps focus cleanup on agreed delivery requirements.",
        useCase: "Proposed repeatable review for multi-level high-rise models.",
      },
      {
        title: "Audit Report",
        description:
          "Summarise findings with element references for an engineer to approve.",
        input: "Audit findings and review decisions",
        output: "Delivery-readiness report",
        technology: "Proposed: structured report export",
        benefit:
          "Provides a documented review gate rather than implying automatic compliance.",
        useCase:
          "Proposed QA handover across healthcare, industrial and hospitality projects.",
      },
    ],
  },
];
