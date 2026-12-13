import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const MODEL_ID = 'gemini-4-hydrogen';

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'AI quota reached. Please verify your API key quota in Settings > Secrets.' };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Gemini API key is missing or invalid. Check Settings > Secrets.' };
  }
  return { status: 500, message: msg || 'AI service request failed.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/predictive-schedule', async (req, res) => {
    try {
      const { tasks, customers, currentDate } = req.body as {
        tasks: Array<{
          id: string;
          title: string;
          priority: string;
          status: string;
          durationMinutes: number;
          dueDate: string;
          customerName: string;
        }>;
        customers: Array<{ name: string; company: string; tier: string; slaHours: number; status: string }>;
        currentDate: string;
      };

      if (!Array.isArray(tasks) || tasks.length === 0) {
        return res.status(400).json({ error: 'Provide at least one active task to schedule.' });
      }

      const activeTasks = tasks.filter((t) => t.status !== 'completed').slice(0, 15);
      if (activeTasks.length === 0) {
        return res.status(400).json({ error: 'All tasks are already completed.' });
      }

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `You are Meridian OS Predictive Scheduling Engine.
Today's date context: ${currentDate || '2026-12-13'}.
Customer SLA context: ${JSON.stringify(customers.slice(0, 12))}
Active tasks requiring optimal time-blocking between 08:30 and 17:30:
${JSON.stringify(activeTasks)}

Assign non-overlapping optimal time slots (HH:MM 24h format, e.g., "09:00", "10:15", "13:30") prioritizing urgent/high-tier SLA customers earlier in the day, grouping deep work, and leaving buffer between customer calls.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              capacityInsight: {
                type: Type.STRING,
                description: 'One concise executive sentence summarizing daily capacity and SLA risk mitigation.',
              },
              utilizationForecastPercent: {
                type: Type.INTEGER,
                description: 'Projected daily productive utilization from 0 to 100.',
              },
              allocations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    taskId: { type: Type.STRING },
                    recommendedStart: { type: Type.STRING, description: 'Time in HH:MM 24h format' },
                    durationMinutes: { type: Type.INTEGER },
                    confidence: { type: Type.INTEGER, description: 'Confidence score 0-100' },
                    rationale: { type: Type.STRING, description: 'Brief 1-sentence reason for slot placement' },
                  },
                  required: ['taskId', 'recommendedStart', 'durationMinutes', 'confidence', 'rationale'],
                },
              },
            },
            required: ['capacityInsight', 'utilizationForecastPercent', 'allocations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/workflow-generate', async (req, res) => {
    try {
      const { prompt, customerName, customerIndustry, slaHours } = req.body as {
        prompt: string;
        customerName: string;
        customerIndustry: string;
        slaHours: number;
      };

      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'Workflow objective prompt is required.' });
      }

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Design a customized daily business automation workflow for customer "${customerName}" (${customerIndustry}, SLA target ${slaHours}h).
Operator goal: "${prompt}"
Choose the most appropriate trigger from: inbound_email, missed_call, sla_threshold, daily_digest, manual.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Clear 3-6 word workflow name' },
              trigger: {
                type: Type.STRING,
                description: 'Must be one of: inbound_email, missed_call, sla_threshold, daily_digest, manual',
              },
              actionSummary: { type: Type.STRING, description: 'Concise 1-2 sentence description of automated steps' },
              aiPromptTemplate: { type: Type.STRING, description: 'Operational instruction template for AI runs' },
              estimatedMinutesSavedPerRun: { type: Type.INTEGER },
              initialTaskTitle: { type: Type.STRING, description: 'Immediate onboarding/verification task title' },
              initialTaskPriority: { type: Type.STRING, description: 'One of: urgent, high, medium, low' },
            },
            required: [
              'name',
              'trigger',
              'actionSummary',
              'aiPromptTemplate',
              'estimatedMinutesSavedPerRun',
              'initialTaskTitle',
              'initialTaskPriority',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/workflow-execute', async (req, res) => {
    try {
      const { workflow, customer, recentComms } = req.body as {
        workflow: { name: string; trigger: string; actionSummary: string; aiPromptTemplate: string };
        customer: { name: string; company: string; tier: string; slaHours: number; status: string };
        recentComms: Array<{ channel: string; subject: string; body: string; status: string }>;
      };

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Execute business workflow "${workflow.name}" (trigger: ${workflow.trigger}).
Rule: ${workflow.actionSummary}
Instruction: ${workflow.aiPromptTemplate}
Customer context: ${JSON.stringify(customer)}
Recent communications: ${JSON.stringify((recentComms || []).slice(0, 5))}

Produce a concrete operational execution output, estimated minutes saved, and an actionable follow-up task.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executionSummary: { type: Type.STRING, description: '2-sentence outcome report of what the workflow automated' },
              minutesSaved: { type: Type.INTEGER },
              followUpTaskTitle: { type: Type.STRING },
              followUpTaskPriority: { type: Type.STRING, description: 'One of: urgent, high, medium, low' },
              followUpTaskDuration: { type: Type.INTEGER },
              followUpRationale: { type: Type.STRING },
            },
            required: [
              'executionSummary',
              'minutesSaved',
              'followUpTaskTitle',
              'followUpTaskPriority',
              'followUpTaskDuration',
              'followUpRationale',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/communication-assist', async (req, res) => {
    try {
      const { mode, customer, contextText, tone } = req.body as {
        mode: 'draft_email' | 'summarize_call' | 'triage_inbound';
        customer: { name: string; company: string; tier: string; slaHours: number };
        contextText: string;
        tone?: string;
      };

      if (!contextText || typeof contextText !== 'string') {
        return res.status(400).json({ error: 'Communication context is required.' });
      }

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Mode: ${mode}
Tone: ${tone || 'Executive, concise, reassuring'}
Customer: ${customer.name} at ${customer.company} (${customer.tier}, ${customer.slaHours}h SLA)
Input / Notes / Transcript:
${contextText}

Generate a crisp subject line, email/note body, 1-sentence AI triage summary, and suggested follow-up task.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              body: { type: Type.STRING },
              aiSummary: { type: Type.STRING },
              suggestedTaskTitle: { type: Type.STRING },
              suggestedPriority: { type: Type.STRING, description: 'One of: urgent, high, medium, low' },
            },
            required: ['subject', 'body', 'aiSummary', 'suggestedTaskTitle', 'suggestedPriority'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/workloader-customize', async (req, res) => {
    try {
      const { template, company, industry, slaHours, customNotes } = req.body as {
        template: {
          name: string;
          summary: string;
          workflows: Array<{ name: string; trigger: string; actionSummary: string; aiPromptTemplate: string }>;
          tasks: Array<{ title: string; description: string; priority: string; durationMinutes: number }>;
          kickoffEmail: { subject: string; body: string; aiSummary: string };
        };
        company: string;
        industry: string;
        slaHours: number;
        customNotes?: string;
      };

      if (!template || !company) {
        return res.status(400).json({ error: 'Template and company details are required.' });
      }

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `You are Meta AI Workloader inside Outlook OS.
Customize the following company workflow template for "${company}" (Industry: ${industry}, SLA: ${slaHours}h).
Operator customization notes: ${customNotes || 'Standard execution aligned to company SLA.'}
Base template: ${JSON.stringify(template)}

Return tailored workflow rules, ordered operational tasks, and kickoff email specific to ${company}. Keep triggers in [inbound_email, missed_call, sla_threshold, daily_digest, manual] and priorities in [urgent, high, medium, low].`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              workflows: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    trigger: { type: Type.STRING },
                    actionSummary: { type: Type.STRING },
                    aiPromptTemplate: { type: Type.STRING },
                  },
                  required: ['name', 'trigger', 'actionSummary', 'aiPromptTemplate'],
                },
              },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    durationMinutes: { type: Type.INTEGER },
                  },
                  required: ['title', 'description', 'priority', 'durationMinutes'],
                },
              },
              kickoffEmail: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  body: { type: Type.STRING },
                  aiSummary: { type: Type.STRING },
                },
                required: ['subject', 'body', 'aiSummary'],
              },
            },
            required: ['workflows', 'tasks', 'kickoffEmail'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/meeting-assist', async (req, res) => {
    try {
      const { mode, title, company, participants, notesOrContext } = req.body as {
        mode: 'generate_agenda' | 'summarize_meeting';
        title: string;
        company: string;
        participants: string[];
        notesOrContext?: string;
      };

      if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'Meeting title is required.' });
      }

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents:
          mode === 'generate_agenda'
            ? `You are Meta AI Meeting Assistant inside Outlook OS.
Create a concise, time-boxed team meeting agenda for "${title}" with ${company || 'Internal Team'} (Participants: ${(participants || []).join(', ')}).
Additional context: ${notesOrContext || 'Align on workflow automation status, SLAs, and next steps.'}`
            : `You are Meta AI Meeting Assistant inside Outlook OS.
Summarize the completed video meeting "${title}" with ${company || 'Internal Team'} (Participants: ${(participants || []).join(', ')}).
Meeting notes & chat log:
${notesOrContext || 'Team aligned on workflow milestones and immediate follow-ups.'}

Provide an executive summary and 1-2 concrete follow-up action tasks.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              agenda: { type: Type.STRING, description: 'Structured agenda text when generating agenda' },
              summary: { type: Type.STRING, description: 'Concise 2-3 sentence executive summary' },
              actionItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    priority: { type: Type.STRING, description: 'urgent, high, medium, or low' },
                    durationMinutes: { type: Type.INTEGER },
                  },
                  required: ['title', 'priority', 'durationMinutes'],
                },
              },
            },
            required: ['agenda', 'summary', 'actionItems'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/fitness-bi-analyze', async (req, res) => {
    try {
      const { mode, deal, portfolio } = req.body as {
        mode: 'deal_diligence' | 'portfolio_forecast';
        deal?: {
          assetName: string;
          sector: string;
          stage: string;
          location: string;
          capitalCommitted: number;
          annualRevenue: number;
          ebitdaMarginPercent: number;
          projectedIrrPercent: number;
          paybackMonths: number;
          activeMembers: number;
          monthlyChurnPercent: number;
          ltvCacRatio: number;
          notes?: string;
        };
        portfolio?: Array<{
          assetName: string;
          sector: string;
          stage: string;
          location: string;
          capitalCommitted: number;
          annualRevenue: number;
          ebitdaMarginPercent: number;
          projectedIrrPercent: number;
          paybackMonths: number;
          activeMembers: number;
          monthlyChurnPercent: number;
          ltvCacRatio: number;
        }>;
      };

      if (mode === 'deal_diligence') {
        if (!deal || !deal.assetName) {
          return res.status(400).json({ error: 'Investment deal details are required for diligence.' });
        }

        const response = await ai.models.generateContent({
          model: MODEL_ID,
          contents: `You are Meta AI Fitness Capital Investment Business Intelligence Analyst inside Outlook OS.
Analyze this fitness capital investment opportunity and return an institutional-grade investment thesis, concise risk verdict, and 2-3 immediate investment committee diligence tasks.

Asset metrics:
${JSON.stringify(deal)}

Evaluate unit economics (revenue/member, EBITDA contribution, payback months, monthly churn %, LTV/CAC ratio, capex efficiency) for the "${deal.sector}" sector.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                aiThesis: {
                  type: Type.STRING,
                  description: 'Concise 2-3 sentence investment thesis covering unit economics, cash yield, and growth upside.',
                },
                aiRiskVerdict: {
                  type: Type.STRING,
                  description: 'Crisp 1-sentence underwriting verdict & primary risk factor (max 250 chars).',
                },
                recommendedTasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      priority: { type: Type.STRING, description: 'One of: urgent, high, medium, low' },
                      durationMinutes: { type: Type.INTEGER },
                    },
                    required: ['title', 'priority', 'durationMinutes'],
                  },
                },
              },
              required: ['aiThesis', 'aiRiskVerdict', 'recommendedTasks'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        return res.json(parsed);
      }

      if (mode === 'portfolio_forecast') {
        if (!Array.isArray(portfolio) || portfolio.length === 0) {
          return res.status(400).json({ error: 'At least one fitness investment asset is required for portfolio forecast.' });
        }

        const response = await ai.models.generateContent({
          model: MODEL_ID,
          contents: `You are Meta AI Fitness Capital Portfolio Strategist inside Outlook OS.
Analyze the following fitness capital portfolio across sectors (Boutique Studio, Multi-Site Gym, Recovery & Longevity, Connected Fitness Tech, Real Estate Buildout):
${JSON.stringify(portfolio.slice(0, 25))}

Return an executive portfolio headline, one actionable capital allocation insight, and 3 stress-tested 12-month scenario projections labeled exactly "Conservative", "Base Case", and "Upside".`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                portfolioHeadline: {
                  type: Type.STRING,
                  description: 'One crisp executive sentence summarizing portfolio yield, churn sensitivity, and IRR trajectory.',
                },
                capitalAllocationInsight: {
                  type: Type.STRING,
                  description: 'Actionable 1-2 sentence recommendation on sector weighting and next capital deployment.',
                },
                scenarioProjections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING, description: 'Conservative, Base Case, or Upside' },
                      projectedPortfolioEbitda: { type: Type.INTEGER, description: 'Projected 12m annualized portfolio EBITDA in USD' },
                      blendedIrrPercent: { type: Type.NUMBER, description: 'Projected blended IRR percentage' },
                      keyDriver: { type: Type.STRING, description: 'Short 1-sentence primary driver or assumption' },
                    },
                    required: ['label', 'projectedPortfolioEbitda', 'blendedIrrPercent', 'keyDriver'],
                  },
                },
              },
              required: ['portfolioHeadline', 'capitalAllocationInsight', 'scenarioProjections'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        return res.json(parsed);
      }

      return res.status(400).json({ error: 'Invalid analysis mode. Use deal_diligence or portfolio_forecast.' });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/gn-lab-verify', async (req, res) => {
    try {
      const {
        sampleName,
        verificationScope,
        exponentNx,
        exponentNy,
        exponentNz,
        semiAxisA,
        semiAxisB,
        semiAxisC,
        colormap,
        swatchFinish,
        viewAzimuth,
        viewElevation,
        computedArea,
        computedVolume,
        maxResidualError,
        notes,
      } = req.body as {
        sampleName: string;
        verificationScope: string;
        exponentNx: number;
        exponentNy: number;
        exponentNz: number;
        semiAxisA: number;
        semiAxisB: number;
        semiAxisC: number;
        colormap: string;
        swatchFinish: string;
        viewAzimuth: number;
        viewElevation: number;
        computedArea: number;
        computedVolume: number;
        maxResidualError: number;
        notes?: string;
      };

      if (!sampleName) {
        return res.status(400).json({ error: 'Sample name and Gn parameters are required.' });
      }

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `You are Supertech Gn LAB Metrology & nD Geometry Verification Engine inside Outlook OS using Meta AI.
Verify the following test specimen against the Mother Gn equation (|x/a|^{n_x} + |y/b|^{n_y} = 1, 3D superellipsoid extension, Th6 A(6)=23.131455, S28=22/28), MATLAB colormap specification, and paint swatch finish tolerance.

Specimen:
- Name: ${sampleName}
- Scope: ${verificationScope}
- Exponents: nx=${exponentNx}, ny=${exponentNy}, nz=${exponentNz}
- Semi-axes: a=${semiAxisA}, b=${semiAxisB}, c=${semiAxisC}
- Isometric View: (${viewAzimuth}°, ${viewElevation}°)
- Colormap: ${colormap} | Paint Swatch Finish: ${swatchFinish}
- Computed 2D Area A(n): ${computedArea}
- Computed 3D Volume V(n): ${computedVolume}
- Max Boundary Residual Error |LHS - 1|: ${maxResidualError}
- Lab Notes: ${notes || 'Standard Supertech Gn LAB metrology inspection.'}

Determine verification verdict ("verified" if residual <= 1e-4 and axes/exponents nominal, "tolerance_warning" if borderline anisotropy or curvature transition, or "failed" if out of bounds), write a crisp technical metrology certification summary, and propose 1-2 follow-up lab verification tasks.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: {
                type: Type.STRING,
                description: 'Must be exactly one of: verified, tolerance_warning, failed',
              },
              aiLabReport: {
                type: Type.STRING,
                description:
                  '2-3 sentence scientific verification certificate citing Mother Gn residual convergence, 2D/3D integral yield, and colormap/swatch calibration.',
              },
              recommendedTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    priority: { type: Type.STRING, description: 'One of: urgent, high, medium, low' },
                    durationMinutes: { type: Type.INTEGER },
                  },
                  required: ['title', 'priority', 'durationMinutes'],
                },
              },
            },
            required: ['verdict', 'aiLabReport', 'recommendedTasks'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/company-provision', async (req, res) => {
    try {
      const {
        companyName,
        domain,
        industry,
        seatLimit,
        planTier,
        slaDefaultHours,
        workHoursWindow,
        notes,
      } = req.body as {
        companyName: string;
        domain: string;
        industry: string;
        seatLimit: number;
        planTier: string;
        slaDefaultHours: number;
        workHoursWindow: string;
        notes?: string;
      };

      if (!companyName || typeof companyName !== 'string' || !domain || typeof domain !== 'string') {
        return res.status(400).json({ error: 'Company name and corporate domain are required.' });
      }

      const safeDomain = domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').slice(0, 120);

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `You are Meta AI Enterprise Account Architect inside Outlook OS.
Provision a tailored corporate Outlook OS governance policy, initial department seat roster, and Day-1 operational rollout tasks for:
- Company: ${companyName.slice(0, 120)}
- Domain: ${safeDomain}
- Industry: ${(industry || 'Enterprise Operations').slice(0, 80)}
- Plan Tier: ${planTier || 'Enterprise OS'} (${Number(seatLimit) || 25} seats)
- Default Customer SLA: ${Number(slaDefaultHours) || 4}h
- Predictive Work Window: ${workHoursWindow || '08:30 - 17:30'}
- Custom Requirements: ${(notes || 'Unified Mail, Phone Dialer, Video Conferencing, and Workflow OS rollout.').slice(0, 600)}

Return:
1. aiPolicySummary: Crisp 2-3 sentence corporate Meta AI operating charter covering SLA routing, predictive scheduling window, and communication escalation.
2. recommendedSeats: 3-4 realistic functional role seats using @${safeDomain} addresses (fullName, workEmail, department, seatRole strictly in ["Company Admin", "Operations Manager", "Account Executive", "Lab Metrologist", "Analyst"]).
3. starterTasks: 2-3 concrete Day-1 rollout tasks (title, priority in ["urgent", "high", "medium", "low"], durationMinutes 15-120).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              aiPolicySummary: {
                type: Type.STRING,
                description: '2-3 sentence corporate Meta AI operating charter and SLA routing policy.',
              },
              recommendedSeats: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fullName: { type: Type.STRING },
                    workEmail: { type: Type.STRING },
                    department: { type: Type.STRING },
                    seatRole: {
                      type: Type.STRING,
                      description: 'Must be one of: Company Admin, Operations Manager, Account Executive, Lab Metrologist, Analyst',
                    },
                  },
                  required: ['fullName', 'workEmail', 'department', 'seatRole'],
                },
              },
              starterTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    priority: { type: Type.STRING, description: 'urgent, high, medium, or low' },
                    durationMinutes: { type: Type.INTEGER },
                  },
                  required: ['title', 'priority', 'durationMinutes'],
                },
              },
            },
            required: ['aiPolicySummary', 'recommendedSeats', 'starterTasks'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  attachConferenceWebSocketServer(server);

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Outlook OS server running on http://0.0.0.0:${PORT}`);
  });
}

interface ConferenceParticipantState {
  peerId: string;
  displayName: string;
  photoUrl: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  handRaised: boolean;
  joinedAt: number;
}

interface ConferenceChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  time: string;
  text: string;
}

interface ConferenceTranscriptEntry {
  id: string;
  speakerId: string;
  speakerName: string;
  time: string;
  text: string;
}

interface ConferenceRoomState {
  roomCode: string;
  title: string;
  sharedNotes: string;
  participants: Map<string, { state: ConferenceParticipantState; ws: WebSocket }>;
  chat: ConferenceChatEntry[];
  chatIds: Set<string>;
  transcripts: ConferenceTranscriptEntry[];
  transcriptIds: Set<string>;
}

function attachConferenceWebSocketServer(server: http.Server) {
  const wss = new WebSocketServer({ server, path: '/ws/conference' });
  const rooms = new Map<string, ConferenceRoomState>();

  const safeSend = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastRoom = (room: ConferenceRoomState, payload: unknown, excludePeerId?: string) => {
    for (const [peerId, client] of room.participants.entries()) {
      if (excludePeerId && peerId === excludePeerId) continue;
      safeSend(client.ws, payload);
    }
  };

  const getOrCreateRoom = (roomCode: string, title?: string): ConferenceRoomState => {
    const code = roomCode.trim().toUpperCase().slice(0, 64);
    let room = rooms.get(code);
    if (!room) {
      room = {
        roomCode: code,
        title: (title || `Conference Room ${code}`).slice(0, 180),
        sharedNotes: '',
        participants: new Map(),
        chat: [],
        chatIds: new Set(),
        transcripts: [],
        transcriptIds: new Set(),
      };
      rooms.set(code, room);
    } else if (title && title.trim() && room.title === `Conference Room ${code}`) {
      room.title = title.trim().slice(0, 180);
    }
    return room;
  };

  const removePeerFromRoom = (roomCode: string, peerId: string) => {
    const room = rooms.get(roomCode);
    if (!room) return;
    if (!room.participants.has(peerId)) return;
    room.participants.delete(peerId);
    broadcastRoom(room, { type: 'peer:left', peerId });
    if (room.participants.size === 0 && room.chat.length === 0 && !room.sharedNotes) {
      rooms.delete(roomCode);
    }
  };

  wss.on('connection', (ws: WebSocket) => {
    let activeRoomCode: string | null = null;
    let activePeerId: string | null = null;
    let isAlive = true;

    ws.on('pong', () => {
      isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:join') {
        const rawCode = String(msg.roomCode || '').trim().toUpperCase();
        const peerId = String(msg.peerId || '').trim().slice(0, 64);
        if (!rawCode || !peerId) return;

        if (activeRoomCode && activePeerId) {
          removePeerFromRoom(activeRoomCode, activePeerId);
        }

        const room = getOrCreateRoom(rawCode, typeof msg.title === 'string' ? msg.title : undefined);
        const participant: ConferenceParticipantState = {
          peerId,
          displayName: String(msg.displayName || 'Participant').trim().slice(0, 80) || 'Participant',
          photoUrl: typeof msg.photoUrl === 'string' ? msg.photoUrl.slice(0, 500) : '',
          micOn: Boolean(msg.micOn),
          camOn: Boolean(msg.camOn),
          screenOn: Boolean(msg.screenOn),
          handRaised: Boolean(msg.handRaised),
          joinedAt: Date.now(),
        };

        activeRoomCode = room.roomCode;
        activePeerId = peerId;
        room.participants.set(peerId, { state: participant, ws });

        // Send full authoritative room state to the joining peer
        safeSend(ws, {
          type: 'room:init',
          roomCode: room.roomCode,
          title: room.title,
          selfPeerId: peerId,
          participants: Array.from(room.participants.values()).map((p) => p.state),
          chat: room.chat,
          transcripts: room.transcripts,
          sharedNotes: room.sharedNotes,
        });

        // Broadcast join event to existing participants
        broadcastRoom(room, { type: 'peer:joined', participant }, peerId);
        return;
      }

      if (!activeRoomCode || !activePeerId) return;
      const room = rooms.get(activeRoomCode);
      if (!room) return;

      if (type === 'room:leave') {
        removePeerFromRoom(activeRoomCode, activePeerId);
        activeRoomCode = null;
        activePeerId = null;
        return;
      }

      if (type === 'media:state') {
        const entry = room.participants.get(activePeerId);
        if (!entry) return;
        entry.state.micOn = Boolean(msg.micOn);
        entry.state.camOn = Boolean(msg.camOn);
        entry.state.screenOn = Boolean(msg.screenOn);
        entry.state.handRaised = Boolean(msg.handRaised);
        broadcastRoom(room, {
          type: 'peer:media',
          peerId: activePeerId,
          micOn: entry.state.micOn,
          camOn: entry.state.camOn,
          screenOn: entry.state.screenOn,
          handRaised: entry.state.handRaised,
        });
        return;
      }

      if (type === 'webrtc:signal') {
        const targetPeerId = String(msg.targetPeerId || '').trim();
        const target = room.participants.get(targetPeerId);
        if (!target) return;
        safeSend(target.ws, {
          type: 'webrtc:signal',
          fromPeerId: activePeerId,
          signalType: msg.signalType,
          payload: msg.payload,
        });
        return;
      }

      if (type === 'chat:send') {
        const id = String(msg.id || '').trim().slice(0, 64);
        const text = String(msg.text || '').trim().slice(0, 1500);
        if (!id || !text || room.chatIds.has(id)) return;
        const sender = room.participants.get(activePeerId);
        const entry: ConferenceChatEntry = {
          id,
          senderId: activePeerId,
          senderName: sender?.state.displayName || 'Participant',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text,
        };
        room.chatIds.add(id);
        room.chat.push(entry);
        if (room.chat.length > 120) {
          const dropped = room.chat.shift();
          if (dropped) room.chatIds.delete(dropped.id);
        }
        broadcastRoom(room, { type: 'chat:message', message: entry });
        return;
      }

      if (type === 'notes:update') {
        const notes = String(msg.notes || '').slice(0, 4000);
        room.sharedNotes = notes;
        broadcastRoom(
          room,
          { type: 'notes:updated', notes, updatedBy: activePeerId },
          activePeerId
        );
        return;
      }

      if (type === 'reaction:send') {
        const emoji = String(msg.emoji || '').trim().slice(0, 8);
        if (!emoji) return;
        const sender = room.participants.get(activePeerId);
        broadcastRoom(room, {
          type: 'reaction:received',
          peerId: activePeerId,
          displayName: sender?.state.displayName || 'Participant',
          emoji,
          timestamp: Date.now(),
        });
        return;
      }

      if (type === 'transcript:add') {
        const id = String(msg.id || '').trim().slice(0, 64);
        const text = String(msg.text || '').trim().slice(0, 1000);
        if (!id || !text || room.transcriptIds.has(id)) return;
        const sender = room.participants.get(activePeerId);
        const entry: ConferenceTranscriptEntry = {
          id,
          speakerId: activePeerId,
          speakerName: sender?.state.displayName || 'Participant',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text,
        };
        room.transcriptIds.add(id);
        room.transcripts.push(entry);
        if (room.transcripts.length > 200) {
          const dropped = room.transcripts.shift();
          if (dropped) room.transcriptIds.delete(dropped.id);
        }
        broadcastRoom(room, { type: 'transcript:added', entry });
      }
    });

    ws.on('close', () => {
      if (activeRoomCode && activePeerId) {
        removePeerFromRoom(activeRoomCode, activePeerId);
      }
    });

    const heartbeat = setInterval(() => {
      if (!isAlive) {
        clearInterval(heartbeat);
        ws.terminate();
        return;
      }
      isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }, 30000);

    ws.on('close', () => clearInterval(heartbeat));
  });
}

startServer();
