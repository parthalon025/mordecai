import type { CompanyModelData } from "@/lib/company-model/types";

// Microsoft's Company model, as data shaped like the future company file: the leadership principles
// (create clarity, generate energy, deliver success) with the practices behind each, as Microsoft names
// them, and the Themes that tend to carry each practice; Model · Coach · Care; Connect and Connect
// season; the three circles of impact; Microsoft CARES; the culture's decision-check lenses; and which
// practices each activity in the app calls on.

export const MICROSOFT: CompanyModelData = {
  principles: [
    {
      id: "clarity",
      label: "Create clarity",
      light: "Before work starts, write down the goal, why it matters and what done looks like. Ask each person to say it back in their own words.",
      personAsk: "Ask them to turn a messy problem into a one-page plan the party can follow.",
      check: "Could each crawler say the outcome, owner and date for their top priority?",
      proficiencies: [
        {
          id: "synthesize",
          label: "Synthesize the complex",
          how: "Turn a messy problem into a few clear facts and choices.",
          themes: ["Strategic", "Analytical", "Intellection", "Input", "Context", "Connectedness"],
          ask: "Ask them to turn the messiest open problem into a one-page brief: facts, choices and a recommendation.",
          habit: "Before each big decision, write one page with the facts, the choices and a recommendation.",
        },
        {
          id: "shared",
          label: "Ensure shared understanding",
          how: "Check that everyone can say the goal and why it matters in their own words.",
          themes: ["Communication", "Includer", "Individualization", "Empathy", "Harmony", "Relator"],
          ask: "Ask them to close the next battle (meeting) by checking that every crawler can say the decision back.",
          habit: "End each battle (meeting) by asking each crawler to say the decision and their next step back.",
        },
        {
          id: "course",
          label: "Define a course of action",
          how: "Turn direction into decisions, owners and dates.",
          themes: ["Focus", "Command", "Activator", "Arranger", "Futuristic", "Deliberative"],
          ask: "Ask them to turn the next big goal into owners, dates and a decision deadline.",
          habit: "Give every priority one owner, a decision date and a clear picture of done.",
        },
      ],
    },
    {
      id: "energy",
      label: "Generate energy",
      light: "Open each battle (meeting) with a recent win, connect the work to customers and mission, and recognize effort publicly.",
      personAsk: "Ask them to kick off the next push and rally people around it.",
      check: "Did each crawler hear why their work matters, and did you thank someone for helping another succeed?",
      proficiencies: [
        {
          id: "optimism",
          label: "Inspire optimism, creativity and growth",
          how: "Make progress feel possible, invite new ideas and celebrate learning.",
          themes: ["Positivity", "Ideation", "Belief", "Woo", "Activator", "Learner"],
          ask: "Ask them to open the next push with what's possible and one new idea worth trying.",
          habit: "Open each battle (meeting) with one win and one thing the party learned.",
        },
        {
          id: "environment",
          label: "Create an environment where everyone does their best work",
          how: "Make it safe to speak up, include every voice and remove friction.",
          themes: ["Includer", "Harmony", "Empathy", "Individualization", "Relator", "Consistency"],
          ask: "Ask them to make sure every voice is heard in the next decision, especially the quiet ones.",
          habit: "Go round the room before debate so every voice is heard.",
        },
        {
          id: "stronger",
          label: "Build parties stronger tomorrow than today",
          how: "Grow people's skills, share what you know and spread ownership.",
          themes: ["Developer", "Maximizer", "Individualization", "Learner", "Arranger", "Relator"],
          ask: "Ask them to mentor someone through a real piece of work.",
          habit: "Rotate who leads each piece of work, and pair each crawler with someone to learn from.",
        },
      ],
    },
    {
      id: "success",
      label: "Deliver success",
      light: "Agree one owner and date per action, review progress weekly, and remove one blocker every week.",
      personAsk: "Ask them to own delivery of one outcome end to end, with the party's milestones.",
      check: "Did you remove one blocker, especially one that crosses a boundary?",
      proficiencies: [
        {
          id: "innovation",
          label: "Drive innovation people love",
          how: "Start from the customer, and try ideas that make their work or life better.",
          themes: ["Ideation", "Strategic", "Futuristic", "Maximizer", "Empathy", "Significance", "Competition"],
          ask: "Ask them to bring one customer-tested idea to the next battle (meeting).",
          habit: "Start each new piece of work with one customer story: what would they love?",
        },
        {
          id: "boundaryless",
          label: "Be boundary-less in seeking solutions",
          how: "Look for answers across groups and organizations, not only inside your own.",
          themes: ["Woo", "Connectedness", "Adaptability", "Input", "Relator", "Communication", "Includer"],
          ask: "Ask them to find a group that has already solved a problem you're facing, and bring back what works.",
          habit: "For each hard problem, ask which other group has already solved it, then go and ask them.",
        },
        {
          id: "tenacious",
          label: "Tenaciously pursue the right outcomes",
          how: "Stay with the outcome through obstacles, without cutting corners.",
          themes: ["Achiever", "Responsibility", "Discipline", "Restorative", "Focus", "Belief", "Self-Assurance", "Competition"],
          ask: "Ask them to own one outcome end to end, including the blockers outside the party.",
          habit: "Review outcomes, not activity: what moved for customers or the business this week?",
        },
      ],
    },
  ],

  managerExpectations: [
    {
      id: "model",
      label: "Model",
      practices: [
        { label: "Live the culture", how: "Growth mindset, customer obsessed, diverse and inclusive, One Microsoft." },
        { label: "Embody the values", how: "Respect, integrity and accountability, especially under pressure." },
        { label: "Practice the leadership principles", how: "Create clarity, generate energy and deliver success where the party can see it." },
      ],
      themes: ["Responsibility", "Belief", "Consistency", "Discipline", "Command", "Self-Assurance", "Achiever", "Significance"],
      plan: "Pick one behavior you want the party to copy this month, and do it visibly every week.",
      check: "Did you act on respect, integrity and accountability, especially under pressure?",
    },
    {
      id: "coach",
      label: "Coach",
      practices: [
        { label: "Define party objectives and outcomes", how: "Agree what success looks like, then let people own how." },
        { label: "Enable success across boundaries", how: "Clear blockers with other groups, and connect crawlers to people who can help." },
        { label: "Help the party adapt and learn", how: "Debrief often, and turn lessons into the next plan." },
      ],
      themes: ["Developer", "Individualization", "Maximizer", "Learner", "Arranger", "Strategic", "Futuristic", "Ideation"],
      plan: "Put one coaching question on every duel (1:1) agenda, and let them answer before you advise.",
      check: "Did you ask \"What would you do?\" before giving your answer?",
    },
    {
      id: "care",
      label: "Care",
      practices: [
        { label: "Attract and retain great people", how: "Make this a party people want to join and stay in." },
        { label: "Know individual capabilities and aspirations", how: "Know each crawler's strengths and what they want next." },
        { label: "Invest in others' growth", how: "Give stretch, feedback and recognition that build their future." },
      ],
      themes: ["Empathy", "Harmony", "Includer", "Relator", "Positivity", "Connectedness", "Adaptability", "Woo"],
      plan: "Block 10 minutes a week to check how each person is doing, not just what they're doing.",
      check: "Did you adapt one thing to a crawler's strengths or to what they want next?",
    },
  ],

  performanceConversation: { name: "Connect", season: "Connect season", seasonWeeks: 6 },

  circlesOfImpact: {
    circles: [
      { id: "solo", game: "Solo", label: "Individual impact", hint: "What they delivered, and the outcome it drove.", focus: "own", themes: [] },
      {
        id: "assist",
        game: "Assist",
        label: "Contributing to others' success",
        hint: "Mentoring, unblocking or helping someone else win.",
        focus: "others",
        themes: ["Developer", "Includer", "Arranger", "Individualization", "Relator", "Empathy", "Maximizer", "Positivity"],
      },
      {
        id: "combo",
        game: "Combo",
        label: "Building on others' work",
        hint: "Reusing or extending someone else's work instead of starting over.",
        focus: "reuse",
        themes: ["Input", "Learner", "Connectedness", "Context", "Adaptability", "Arranger", "Intellection", "Strategic"],
      },
    ],
    mentoring: "assist",
  },

  supportReferral: {
    program: "Microsoft CARES",
    line: "Point them to Microsoft CARES for free, confidential counseling and support, for them and their family. Listen and help; don't diagnose.",
  },

  cultureAndValues: {
    lenses: [
      { label: "Customer obsessed", text: "Which customer outcome changes, and how will we see it?" },
      { label: "Diverse and inclusive", text: "Whose perspective is missing? Ask for dissent before the decision hardens." },
      { label: "One Microsoft", text: "Which other groups does this touch, and who should hear it from us first?" },
      { label: "Growth mindset", text: "What will we learn, and what would make us change course?" },
      { label: "Security and quality", text: "What could this put at risk, and who should check it?" },
    ],
  },

  callsOn: {
    // Who could lead each co-op phase.
    "coop.align": ["shared", "course", "synthesize"],
    "coop.act": ["environment", "optimism", "stronger"],
    "coop.adapt": ["stronger", "synthesize", "tenacious"],
    // Who could facilitate each Battle exercise; "exercise" for one not listed.
    exercise: ["shared"],
    "exercise.spotting": ["optimism", "stronger"],
    "exercise.how-to-work": ["shared", "environment"],
    "exercise.disagree": ["environment", "shared"],
    "exercise.premortem": ["synthesize", "tenacious"],
    "exercise.owners": ["course", "tenacious"],
    "exercise.voices": ["environment", "shared"],
    "exercise.pitch": ["optimism", "boundaryless"],
    "exercise.retro": ["stronger", "synthesize"],
    "exercise.stretch": ["stronger", "optimism"],
    "exercise.purpose": ["shared", "course"],
    "exercise.circles": ["stronger", "environment"],
    "exercise.boundary": ["boundaryless", "course"],
    // Each Path's moves, numbered from 1 in the Path's order.
    "path.specialist.1": ["boundaryless", "course"],
    "path.specialist.2": ["synthesize", "shared"],
    "path.specialist.3": ["stronger"],
    "path.specialist.4": ["innovation", "tenacious"],
    "path.specialist.5": ["innovation", "synthesize"],
    "path.lead.1": ["course", "synthesize"],
    "path.lead.2": ["shared", "course"],
    "path.lead.3": ["boundaryless", "tenacious"],
    "path.lead.4": ["stronger", "environment"],
    "path.lead.5": ["environment", "optimism"],
    "path.guide.1": ["stronger", "environment"],
    "path.guide.2": ["stronger", "shared"],
    "path.guide.3": ["shared", "environment"],
    "path.guide.4": ["environment", "tenacious"],
  },
};
