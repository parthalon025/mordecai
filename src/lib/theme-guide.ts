import type { Domain } from "@/lib/roster";
import { fromSkin, sayAll } from "@/lib/skin";

// Coaching reference for the 34 CliftonStrengths themes, paraphrased from
// Gallup's public theme definitions and its "balcony / basement" descriptors.
// `best` = the theme at its most productive; `watch` = how it can look when
// overused or under stress; `ask` = a 1:1 question that aims the theme.
export interface ThemeGuide {
  summary: string;
  best: string;
  watch: string;
  ask: string;
}

// Written once with term placeholders ({party}); THEME_GUIDE fills them in the Skin's words.
const THEME_GUIDE_TEXT: Record<string, ThemeGuide> = {
  // Strategic Thinking
  Analytical: {
    summary: "Searches for reasons and causes and weighs every factor that could affect a situation.",
    best: "Logical, thorough and data-driven; tests ideas before trusting them.",
    watch: "Can come across as critical or never satisfied with the answer; may slow decisions with more questions.",
    ask: "What evidence would make you confident in this decision?",
  },
  Context: {
    summary: "Understands the present by looking at the past and how things came to be.",
    best: "Brings history and lessons learned; explains why things are the way they are.",
    watch: "Can seem slow to embrace change or anchored in how it was done before.",
    ask: "What from past experience should shape how we approach this?",
  },
  Futuristic: {
    summary: "Inspired by what could be, and energizes others with a vision of the future.",
    best: "Visionary and imaginative; makes the future feel real for others.",
    watch: "Can seem disconnected from present constraints or short on practical next steps.",
    ask: "What does success look like a year from now, and what is the first step toward it?",
  },
  Ideation: {
    summary: "Fascinated by ideas; finds connections between things that seem unrelated.",
    best: "Creative, quick to see new angles, improves on what already exists.",
    watch: "Can start more than they finish or create rework by changing direction.",
    ask: "Which one idea is worth taking all the way to done this month?",
  },
  Input: {
    summary: "Craves to know more; collects and archives information, ideas and resources.",
    best: "Resourceful and knowledgeable; the person others go to for information.",
    watch: "Can gather without acting, or overwhelm others with detail.",
    ask: "Who in the {party} would benefit most from what you have gathered?",
  },
  Intellection: {
    summary: "Characterized by intellectual activity; introspective and values thoughtful discussion.",
    best: "Deep, reflective thinker who works through hard problems.",
    watch: "Can seem distant, or slow to act while still thinking it through.",
    ask: "When do you do your best thinking, and how can we protect that time?",
  },
  Learner: {
    summary: "Driven to learn and improve continuously; the process of learning energizes them.",
    best: "Catches on quickly and stays curious about new subjects.",
    watch: "Can chase learning for its own sake instead of toward a needed outcome.",
    ask: "What do you want to learn next that would also move the {party}'s work forward?",
  },
  Strategic: {
    summary: "Creates alternative ways to proceed and quickly spots relevant patterns and issues.",
    best: "Sees the path forward, anticipates obstacles and generates options.",
    watch: "Can move ahead before others see the path, or dismiss alternatives too quickly.",
    ask: "Which options did you weigh, and how can you bring others along with your reasoning?",
  },
  // Executing
  Achiever: {
    summary: "Works hard with great stamina and takes satisfaction in being busy and productive.",
    best: "Tireless, strong work ethic, leads by example.",
    watch: "Can overcommit, struggle to say no, or find it hard to switch off.",
    ask: "What would make this week feel productive, and what can come off your plate?",
  },
  Arranger: {
    summary: "Organizes while staying flexible; works out how all the pieces fit for the best result.",
    best: "Juggles many moving parts and finds the most productive configuration.",
    watch: "Can reshuffle plans others thought were settled.",
    ask: "Where could you rearrange people or resources to get a better result?",
  },
  Belief: {
    summary: "Holds enduring core values that give their work a clear purpose.",
    best: "Steadfast and principled; brings meaning to the work.",
    watch: "Can be inflexible when a decision conflicts with their values.",
    ask: "How does this work connect to what matters most to you?",
  },
  Consistency: {
    summary: "Keenly aware of treating people the same; sets clear rules and follows them.",
    best: "Fair and even-handed; builds clear, reliable processes.",
    watch: "Can resist exceptions that a situation genuinely needs.",
    ask: "Where would a clearer shared standard help the {party}?",
  },
  Deliberative: {
    summary: "Takes serious care in making decisions and anticipates obstacles.",
    best: "Good judgment; spots risk early and plans for the unexpected.",
    watch: "Can slow momentum with caution.",
    ask: "What risks do you see that the rest of us might be missing?",
  },
  Discipline: {
    summary: "Enjoys routine and structure; creates order.",
    best: "Organized, precise and dependable on deadlines.",
    watch: "Can be frustrated by ambiguity or last-minute change.",
    ask: "What structure would help this project run smoothly?",
  },
  Focus: {
    summary: "Sets a direction, follows through and corrects course to stay on track.",
    best: "Prioritizes well and keeps the {party} pointed at the goal.",
    watch: "Can tune out input or people that seem off-topic.",
    ask: "What is the one priority that matters most right now?",
  },
  Responsibility: {
    summary: "Takes psychological ownership of what they say they will do.",
    best: "Dependable; owns commitments and follows through.",
    watch: "Can take on too much or find it hard to delegate.",
    ask: "Which commitment could someone else own so you can focus?",
  },
  Restorative: {
    summary: "Adept at dealing with problems: figures out what is wrong and resolves it.",
    best: "Troubleshooter who stays calm and fixes what is broken.",
    watch: "Can get stuck seeing every problem, or focus on what is broken over what is working.",
    ask: "Which problem, if solved, would make the biggest difference?",
  },
  // Relationship Building
  Adaptability: {
    summary: "Prefers to go with the flow; takes things as they come.",
    best: "Flexible, calm through change and easy to work with.",
    watch: "Can seem to lack direction or avoid committing to a long-range plan.",
    ask: "Where does the {party} need you to be the steady one when plans change?",
  },
  Connectedness: {
    summary: "Believes things happen for a reason and sees links between people and events.",
    best: "Big-picture perspective; helps others see purpose and bridges groups.",
    watch: "Can seem idealistic or passive about practical details.",
    ask: "How does your work connect to the larger mission?",
  },
  Developer: {
    summary: "Recognizes and cultivates potential in others and notices small improvements.",
    best: "Encouraging and patient; sees potential in people.",
    watch: "Can keep investing in someone who is not progressing.",
    ask: "Whose growth are you most excited about right now, and how can you help?",
  },
  Empathy: {
    summary: "Senses others' feelings by imagining themselves in others' situations.",
    best: "Attuned to the {party}'s mood; builds trust and understanding.",
    watch: "Can absorb others' emotions or avoid hard decisions that affect people.",
    ask: "What are you picking up about how the {party} is feeling?",
  },
  Harmony: {
    summary: "Looks for consensus and areas of agreement rather than conflict.",
    best: "Facilitator who sees both sides and finds common ground.",
    watch: "Can avoid necessary conflict or hold back a dissenting view.",
    ask: "Where can you help us find agreement, and what disagreement should we surface?",
  },
  Includer: {
    summary: "Accepting of others; notices who feels left out and brings them in.",
    best: "Welcoming; broadens participation.",
    watch: "Can struggle with decisions that leave someone out.",
    ask: "Who is not in the conversation yet that should be?",
  },
  Individualization: {
    summary: "Intrigued by each person's unique qualities and how different people can work together.",
    best: "Tailors their approach to each person; builds well-matched {parties}.",
    watch: "Can find one-size-fits-all decisions hard to make or accept.",
    ask: "What does each person on this project need to do their best work?",
  },
  Positivity: {
    summary: "Brings contagious enthusiasm and gets others excited about what they are doing.",
    best: "Energizing and optimistic; lifts the {party}.",
    watch: "Can be seen as glossing over real problems.",
    ask: "What is going well that we should celebrate?",
  },
  Relator: {
    summary: "Enjoys close relationships and working hard with trusted people toward a goal.",
    best: "Genuine and trusted; builds deep working relationships.",
    watch: "Can seem closed to people outside their circle.",
    ask: "Whose working relationship would you like to build next?",
  },
  // Influencing
  Activator: {
    summary: "Makes things happen by turning thoughts into action; impatient to get started.",
    best: "Self-starter who creates momentum.",
    watch: "Can act before others are ready.",
    ask: "What should we start now instead of discussing further?",
  },
  Command: {
    summary: "Has presence; takes control of a situation and makes decisions.",
    best: "Direct, decisive and clear; steps up when it matters.",
    watch: "Can come across as forceful or domineering.",
    ask: "Where does the {party} need someone to make the call?",
  },
  Communication: {
    summary: "Finds it easy to put thoughts into words; a strong conversationalist and presenter.",
    best: "Storyteller and clear presenter who energizes a room.",
    watch: "Can talk more than listen.",
    ask: "What story do we need to tell about this work, and to whom?",
  },
  Competition: {
    summary: "Measures progress against the performance of others and strives to win.",
    best: "Driven and motivated by a clear scoreboard.",
    watch: "Can turn {crawlers} into rivals or take losses hard.",
    ask: "What scoreboard would motivate you here?",
  },
  Maximizer: {
    summary: "Focuses on strengths to turn something strong into something superb.",
    best: "Raises the bar and invests in what already works.",
    watch: "Can lose interest in fixing weaknesses or seem never satisfied.",
    ask: "What is already strong that we could make excellent?",
  },
  "Self-Assurance": {
    summary: "Confident in their ability to manage their own life; guided by an inner compass.",
    best: "Confident, independent and steady under pressure.",
    watch: "Can seem unwilling to take input.",
    ask: "Where are you sure we are right, and whose input would test that?",
  },
  Significance: {
    summary: "Wants to make a big impact and be recognized as credible and important.",
    best: "Ambitious for impact; raises the {party}'s profile.",
    watch: "Can chase visible work over essential work.",
    ask: "What impact do you want this work to have, and how should we recognize it?",
  },
  Woo: {
    summary: "Loves meeting new people and winning them over.",
    best: "Networker who breaks the ice and opens doors.",
    watch: "Can keep relationships at the surface.",
    ask: "Who could you connect us with to move this forward?",
  },
};

// What each domain contributes to a team (paraphrasing Gallup).
const DOMAIN_CONTRIBUTION_TEXT: Record<Domain, string> = {
  "Strategic Thinking": "Absorbs and analyzes information to inform better decisions.",
  Executing: "Makes things happen and gets work across the line.",
  "Relationship Building": "Builds the relationships that hold {a party} together.",
  Influencing: "Takes charge, speaks up and makes sure the {party} is heard.",
};

/** The 34 themes' coaching reference, in the words of the Skin in use. */
export const THEME_GUIDE: Record<string, ThemeGuide> = fromSkin(() => sayAll(THEME_GUIDE_TEXT));

/** What each domain contributes, in the words of the Skin in use. */
export const DOMAIN_CONTRIBUTION: Record<Domain, string> = fromSkin(() => sayAll(DOMAIN_CONTRIBUTION_TEXT));
