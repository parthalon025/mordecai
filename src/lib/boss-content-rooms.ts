import type { Room, RoleId, RoomCategory, Pressure, ApproachId } from "@/lib/boss-types";
import type { Domain } from "@/lib/roster";

// Starter rooms. Keys are stable forever: comparisons across Parties use them.
// Every room passes the authoring standard (60–120 words, ends on a "would"
// question, no theme names, one approach per domain, no real names).

const U = "2026-10-27";

const S: Domain = "Strategic Thinking";
const E: Domain = "Executing";
const R: Domain = "Relationship Building";
const I: Domain = "Influencing";

type Draft = {
  slug: string;
  title: string;
  category: RoomCategory;
  pressures: Pressure[];
  happening: string;
  involved: string;
  stakes: string;
  success: string;
  constraints: string;
  /** Approach options in A–D order. */
  options: [Domain, string][];
};

const IDS: ApproachId[] = ["A", "B", "C", "D"];

function pack(role: RoleId, drafts: Draft[]): Room[] {
  return drafts.map((d) => ({
    key: `starter:${role}:${d.slug}`,
    source: "starter",
    title: d.title,
    category: d.category,
    role,
    pressures: d.pressures,
    happening: d.happening,
    involved: d.involved,
    stakes: d.stakes,
    success: d.success,
    constraints: d.constraints,
    approaches: d.options.map(([domain, text], i) => ({ id: IDS[i], text, domain })),
    type: "single",
    referenceType: "none",
    updated: U,
  }));
}

const EXAMPLE_ROOMS: Room[] = [
  {
    key: "starter:general:priorities-collide",
    source: "starter",
    title: "Two urgent asks, one afternoon",
    category: "planning-and-priorities",
    role: "general",
    pressures: ["time", "conflict"],
    happening:
      "It's 1 p.m. Your skip-level manager needs a summary for a leadership review at 4 p.m., and a partner group just told you their launch slips unless you sign off on a shared plan today. Both sent follow-ups in the last hour. Two people on your side are out sick, and the shared plan has open gaps nobody has reviewed. What would you do in the next three hours?",
    involved: "Your skip-level manager, the partner group's lead, and the people on your side who are in today.",
    stakes: "A leadership review this afternoon and a partner launch date. Both happen today.",
    success: "Both asks are handled or clearly reset by 4 p.m., and nobody is surprised.",
    constraints: "Two people are out. The plan has gaps. You can't move the leadership review.",
    approaches: [
      { id: "A", text: "Call the partner lead now and agree what a sign-off today really needs.", domain: "Relationship Building" },
      { id: "B", text: "Block the next two hours, split both asks into steps and work through them.", domain: "Executing" },
      { id: "C", text: "Tell your skip-level manager which ask you'll lead with and why, then act.", domain: "Influencing" },
      { id: "D", text: "Check what each delay would actually cost before deciding which comes first.", domain: "Strategic Thinking" },
    ],
    type: "single",
    referenceType: "none",
    updated: U,
  },
  {
    key: "starter:customer-success:outage-renewal",
    source: "starter",
    title: "Down for three hours, renewal in four months",
    category: "customer-escalation",
    role: "customer-success",
    pressures: ["time", "failure"],
    happening:
      "A top customer's production system has been down for three hours, and their renewal is four months out. Their CIO has emailed your executive sponsor directly, and the support case has bounced between two engineering groups. The customer's project lead calls you every 30 minutes, and the next customer call starts in 30 minutes. You own the relationship. What would you do in the next hour?",
    involved: "The customer's CIO and project lead, your executive sponsor, and two engineering groups.",
    stakes: "Their production system today, and a renewal four months out.",
    success: "The customer knows who owns the fix and when they'll hear next, and the case has one owner.",
    // wording-ok: the customer's production system, not the System
    constraints: "You can't fix the system yourself. The next customer call starts in 30 minutes.",
    approaches: [
      { id: "A", text: "Pull both engineering groups into one call, name an owner and set update times.", domain: "Executing" },
      { id: "B", text: "Brief your executive sponsor first so the CIO hears one clear message from us.", domain: "Influencing" },
      { id: "C", text: "Call the project lead now, listen, and agree on how they want updates.", domain: "Relationship Building" },
      { id: "D", text: "Map what failed and what the likely causes are before the customer call.", domain: "Strategic Thinking" },
    ],
    type: "single",
    referenceType: "none",
    updated: U,
  },
];

const CUSTOMER_SUCCESS: Draft[] = [
  {
    slug: "seat-cut-at-renewal",
    title: "They want to cut 40 percent of seats",
    category: "renewal-and-growth",
    pressures: ["resources", "opportunity"],
    happening:
      "Your largest mid-size customer renews in six weeks. This morning their finance director emailed you and your sales partner: they plan to cut 40 percent of their seats because of a budget review. Usage data shows two departments barely log in, but a third department doubled its usage last quarter and keeps asking for a feature in the higher tier. Your sales partner wants to push back hard on price. What would you do before the call on Thursday?",
    involved: "The customer's finance director, their department leads, and your sales partner.",
    stakes: "A large share of renewal revenue and the account's long-term growth.",
    success: "The renewal closes at a size the customer can defend and you can grow from.",
    constraints: "You can't offer discounts yourself, and the call is in three days.",
    options: [
      [I, "Make the case to the finance director that the busy department justifies a higher tier."],
      [S, "Break down usage by department and find where cutting seats would hurt them most."],
      [R, "Call the department heads to learn what each group really needs before Thursday."],
      [E, "Build a right-sized renewal proposal with clear seat counts and send it ahead of time."],
    ],
  },
  {
    slug: "champion-leaves",
    title: "Your champion just resigned",
    category: "change-and-adoption",
    pressures: ["change", "ambiguity"],
    happening:
      "On Monday your main contact at a key customer, the operations director who chose your product, posted that Friday is her last day. Nobody has named a replacement. The rollout to their second region is half done, and the regional manager there has missed your last two check-ins. Their renewal is seven months away, and your executive sponsor just asked you in chat who will own the account on their side. What would you do this week?",
    involved: "The departing operations director, the regional manager, and your executive sponsor.",
    stakes: "A half-finished rollout and an account with no internal owner.",
    success: "A new owner on their side is known and the rollout has a next step.",
    constraints: "The director leaves Friday, and you can't choose her replacement.",
    options: [
      [R, "Meet the departing director this week and ask who she trusts to carry this forward."],
      [E, "Document the rollout status, open items and owners, and share it with the customer."],
      [S, "Map who else uses the product and who stands to gain or lose from the rollout."],
      [I, "Ask your executive sponsor to call their leadership and push for a named owner."],
    ],
  },
  {
    slug: "low-adoption-quarter-review",
    title: "Usage is falling before the quarterly review",
    category: "change-and-adoption",
    pressures: ["failure", "time"],
    happening:
      "Your quarterly business review with a large customer is next Tuesday. Active users dropped from 1,200 to 700 over the last 90 days, and nobody on their side has mentioned it. Their sponsor's assistant emailed asking for the slides by Friday. A support engineer told you the drop started when the customer changed their sign-in system, but that's not confirmed. Your manager wants to see the deck Thursday. What would you put in front of the customer, and what would you do first?",
    involved: "The customer's sponsor, a support engineer, and your manager.",
    stakes: "The customer's trust and an early warning sign for the renewal.",
    success: "The customer sees the drop, its likely cause and a plan to recover.",
    constraints: "The cause isn't confirmed, and slides are due in two days.",
    options: [
      [E, "Confirm the sign-in cause with support by Wednesday and draft a recovery plan with dates."],
      [I, "Lead the review with the drop and a clear ask for their help to reverse it."],
      [S, "Look for other patterns in the usage data before deciding what the story is."],
      [R, "Call the sponsor before Friday so the drop isn't a surprise in the room."],
    ],
  },
  {
    slug: "upsell-on-shaky-account",
    title: "An upsell on an account that isn't healthy",
    category: "renewal-and-growth",
    pressures: ["opportunity", "conflict"],
    happening:
      "A customer's new head of digital wants to add three more business units, which would nearly double the contract. Your sales partner wants a proposal out by Friday to close it this quarter. But the current deployment has 14 open support cases, two of them six weeks old, and the original users still complain in every monthly call. The head of digital hasn't heard those complaints. What would you do about the expansion and the open cases?",
    involved: "The customer's head of digital, the original users, and your sales partner.",
    stakes: "A deal that could double the account, and the trust of current users.",
    success: "Growth moves forward without hiding problems that would sink it later.",
    constraints: "Sales wants the proposal by Friday, and the cases won't close by then.",
    options: [
      [S, "Weigh which open cases would hit the new units and plan around those risks first."],
      [R, "Bring the original users and the head of digital together to hear each other."],
      [E, "Set a dated fix plan for the 14 cases and attach it to the proposal."],
      [I, "Tell your sales partner the proposal waits a week until the two oldest cases close."],
    ],
  },
  {
    slug: "promise-sales-made",
    title: "A promise that was never in the contract",
    category: "ethics-and-trust",
    pressures: ["ethics", "conflict"],
    happening:
      "Three weeks after signing, a new customer's IT director emails you asking when the custom reporting feature will be ready. You check the contract: it isn't there. The account executive who closed the deal tells you in chat that he mentioned it as \"likely on the roadmap\" and asks you to keep the customer happy. The product group says the feature isn't planned for at least a year. The IT director wants an answer by Wednesday. What would you tell the customer?",
    involved: "The customer's IT director, the account executive, and the product group.",
    stakes: "A brand-new customer's trust and your credibility as their main contact.",
    success: "The customer gets an honest answer and a workable path, and it doesn't happen again.",
    constraints: "The feature isn't coming soon, and the account executive wants it smoothed over.",
    options: [
      [I, "Tell the IT director plainly that it isn't planned and offer the best alternative."],
      [E, "Pull the deal notes, list every promise made, and flag gaps to your manager."],
      [R, "Meet the account executive first and agree together on an honest message to send."],
      [S, "Find out which reports they need and whether existing tools could cover most of it."],
    ],
  },
  {
    slug: "feature-request-tug-of-war",
    title: "The customer wants it; product says no",
    category: "conflict-and-alignment",
    pressures: ["conflict", "ambiguity"],
    happening:
      "Five of your customers have asked for the same integration in the last quarter. You raised it twice with the product manager, who says it doesn't fit the plan and asked for revenue numbers you don't have. Yesterday one of those customers said they're evaluating a rival tool that has it. Your manager wants you to \"sort it out with product\" before the planning meeting in two weeks. What would you do to move this forward?",
    involved: "The product manager, five customers, and your manager.",
    stakes: "Customers at risk of leaving and your standing with the product group.",
    success: "Product makes an informed decision, and customers hear a clear answer.",
    constraints: "You don't have revenue numbers, and planning is in two weeks.",
    options: [
      [E, "Gather the five requests, contract values and renewal dates into one short brief."],
      [S, "Look at why product said no and find a smaller version that fits their plan."],
      [I, "Ask the product manager's leader for ten minutes in the planning meeting to make the case."],
      [R, "Have coffee with the product manager to understand what pressure they're under."],
    ],
  },
  {
    slug: "portfolio-overload",
    title: "Too many accounts, not enough hours",
    category: "planning-and-priorities",
    pressures: ["resources", "time"],
    happening:
      "A colleague left last month and their 18 accounts landed on you, on top of your own 25. Three of the new accounts renew in the next 60 days, and you haven't met anyone there yet. Your manager says a replacement hire is at least three months away. This morning two customers emailed asking for onboarding sessions for new staff, and one of your own large accounts wants a roadmap review next week. What would you do with the next two weeks?",
    involved: "Your manager, 43 customers, and the people who usually help with onboarding.",
    stakes: "Three near-term renewals and the service level for every account you hold.",
    success: "Every renewal at risk has a plan and no customer feels forgotten.",
    constraints: "No new hire for three months, and your calendar is already full.",
    options: [
      [R, "Introduce yourself by phone to the three renewing accounts before anything else."],
      [I, "Ask your manager to move ten low-risk accounts to someone else this month."],
      [E, "Sort all 43 accounts by renewal date and risk, then block time to match."],
      [S, "Find which requests could be met with group sessions or recorded guides instead."],
    ],
  },
  {
    slug: "new-csm-struggling",
    title: "A new account manager is drowning",
    category: "people-and-growth",
    pressures: ["failure", "resources"],
    happening:
      // wording-ok: the customer records system, not the System
      "You manage a crew of six account managers. One joined four months ago and is behind: two customers have emailed you directly about slow replies, and her notes in the system are thin. In your one-on-one yesterday she said she's fine and just needs time. Your busiest quarter starts in three weeks, and you have no slack to take accounts off her plate. What would you do over the next three weeks?",
    involved: "The new account manager, two unhappy customers, and the rest of your crew.",
    stakes: "Her growth and confidence, and two customers who are losing patience.",
    success: "She knows where she stands and has real help, and customers get timely replies.",
    constraints: "Your crew is at capacity, and the busy quarter starts soon.",
    options: [
      [S, "Review her week with her and find where the time actually goes."],
      [E, "Set a weekly check-in with clear reply targets and track them together."],
      [R, "Pair her with an experienced colleague who can coach her on the hardest accounts."],
      [I, "Tell her directly what the customers said and what has to change by month end."],
    ],
  },
  {
    slug: "employee-usage-data-request",
    title: "They want usage data on individual employees",
    category: "ethics-and-trust",
    pressures: ["ethics", "ambiguity"],
    happening:
      "A customer's HR director emails asking for a report showing exactly when each of their 300 employees logged in over the last six months. She says it's for a performance review process starting next month. The data exists, but your privacy terms only mention aggregate reporting, and the legal group hasn't answered a similar question before. The customer is a strong reference account, and she wants the file by Monday. What would you do?",
    involved: "The customer's HR director, your legal group, and the customer's employees.",
    stakes: "Employee privacy, your company's terms, and a reference customer's goodwill.",
    success: "The request is handled in a way you could defend to anyone involved.",
    constraints: "The terms are unclear, and legal has no past answer to lean on.",
    options: [
      [E, "Hold the request, send it to legal with a clear deadline, and update the director."],
      [I, "Explain to the director why individual data is a risk and offer aggregate views."],
      [R, "Call the director to understand what problem she's trying to solve for her people."],
      [S, "Check what the terms, past contracts and similar products say before replying."],
    ],
  },
  {
    slug: "migration-deadline",
    title: "A forced migration with a hard date",
    category: "delivery-under-pressure",
    pressures: ["time", "change"],
    happening:
      "Your company is retiring the old version of the product on March 31. You have 12 customers still on it, and four haven't replied to three emails about the move. One of them is a hospital system that says they can't change anything during their busy season, which ends in April. The migration group can handle about three customers a week. Today is February 1. What would you do to get everyone moved?",
    involved: "Twelve customers, the migration group, and your leadership.",
    stakes: "Customers losing a working system and a company-wide retirement date.",
    success: "Every customer has a confirmed date, or leadership knows early who won't make it.",
    constraints: "Three migrations a week, a fixed end date, and four silent customers.",
    options: [
      [I, "Escalate the four silent customers to their executives with a firm date and offer."],
      [S, "Work out which customers carry the most risk and plan the order around them."],
      [R, "Visit the hospital system's leads and find a path that respects their busy season."],
      [E, "Lock the migration calendar now and send each customer a confirmed slot."],
    ],
  },
];

const SALES: Draft[] = [
  {
    slug: "quarter-end-discount",
    title: "A big discount on the last day of the quarter",
    category: "ethics-and-trust",
    pressures: ["ethics", "time"],
    happening:
      "It's the last day of the quarter and your region is 6 percent short of its number. A rep tells you a buyer will sign a large deal today if you approve a 35 percent discount and add a clause letting them cancel after 90 days. Finance has said that clause makes the revenue hard to count. Your director texts asking whether the deal is coming in. You have until 5 p.m. What would you do?",
    involved: "The rep, the buyer, your director, and finance.",
    stakes: "Your region's quarter, the deal's real value, and trust with finance.",
    success: "Whatever closes today is a deal you'd be glad to explain next quarter.",
    constraints: "Six hours left, and finance controls how the revenue is counted.",
    options: [
      [E, "Call finance now, confirm exactly what terms count, and rework the offer to fit."],
      [R, "Get on a call with the buyer to understand why they want that exit clause."],
      [S, "Compare this deal's real value against waiting a week for cleaner terms."],
      [I, "Tell your director plainly that the deal comes in clean next week or not today."],
    ],
  },
  {
    slug: "stuck-in-procurement",
    title: "A signed-off deal stuck in procurement",
    category: "delivery-under-pressure",
    pressures: ["time", "ambiguity"],
    happening:
      "Your rep's biggest deal of the year got verbal approval from the buyer's VP three weeks ago. Since then it has sat in their procurement group, which keeps sending new security questions, 40 so far. The VP is on leave for two weeks. Your forecast call with your vice president is Monday, and this deal is a third of your quarter. The rep says it's \"definitely closing\" but can't name a date. What would you do before Monday?",
    involved: "Your rep, the buyer's procurement group, the absent VP, and your vice president.",
    stakes: "A third of the quarter and the accuracy of your forecast.",
    success: "You know the real path to signature and forecast it honestly.",
    constraints: "The sponsor is away, and procurement's process is opaque.",
    options: [
      [S, "Map every step left in their buying process and who signs at each stage."],
      [I, "Ask the rep to call procurement's lead and press for a firm signing date."],
      [E, "Answer all 40 questions by Friday with your security group and send one package."],
      [R, "Find another senior contact who backs the deal and can help while the VP's away."],
    ],
  },
  {
    slug: "territory-reshuffle",
    title: "Territories are being redrawn",
    category: "change-and-adoption",
    pressures: ["change", "conflict"],
    happening:
      "Leadership just announced new territories starting next quarter. Two of your reps lose accounts they've worked for over a year, including deals in late stages. One of them messaged you within ten minutes saying it's unfair and she's thinking about leaving. Another rep gains accounts he's never touched. The rules on who gets credit for open deals won't be published for two weeks. What would you do in the next few days?",
    involved: "Your reps, sales operations, and the leaders who set the new territories.",
    stakes: "Open deals, your reps' earnings, and whether a strong rep stays.",
    success: "Open deals keep moving, and your reps feel treated fairly.",
    constraints: "You can't change the territories, and credit rules aren't out yet.",
    options: [
      [R, "Meet the upset rep today and hear out what worries her most about the change."],
      [I, "Push sales operations to publish credit rules for late-stage deals this week."],
      [E, "List every open deal changing hands and set handover meetings for each one."],
      [S, "Think through how the new map changes where your region's growth will come from."],
    ],
  },
  {
    slug: "forecast-you-dont-trust",
    title: "A forecast you don't trust",
    category: "planning-and-priorities",
    pressures: ["ambiguity", "failure"],
    happening:
      "Your reps' roll-up says the region will hit 104 percent this quarter. Looking closer, you see nine deals marked as likely to close have had no buyer activity in 30 days, and three have close dates that have already slipped twice. Last quarter you missed by 12 percent and your vice president noticed. The forecast is due Thursday at noon. What would you submit, and what would you do first?",
    involved: "Your reps, your vice president, and sales operations.",
    stakes: "Your credibility on the forecast and the company's planning.",
    success: "You submit a number you can stand behind and explain.",
    constraints: "Two days until it's due, and reps believe their own numbers.",
    options: [
      [I, "Tell your vice president early that you're calling a lower number and explain why."],
      [R, "Sit with each rep and talk through their deals without making it an interrogation."],
      [S, "Look at past quarters to see how deals like these actually closed."],
      [E, "Review all nine stale deals by Wednesday and reset stages based on buyer activity."],
    ],
  },
  {
    slug: "lost-deal-review",
    title: "Losing the deal everyone was counting on",
    category: "people-and-growth",
    pressures: ["failure", "change"],
    happening:
      "Yesterday a rep on your crew lost a deal she worked for nine months. The buyer picked a cheaper option and told her only by email. She's been quiet since and skipped this morning's pipeline call. Your director wants a loss review on Friday with \"lessons learned,\" and two other reps are already blaming pricing in the group chat. What would you do with your rep and the rest of your crew this week?",
    involved: "The rep who lost the deal, your director, and the rest of your crew.",
    stakes: "A rep's confidence, morale, and what everyone learns from the loss.",
    success: "The real reasons are understood, and the rep is ready to get back to work.",
    constraints: "The review is Friday, and the pricing debate is already spreading.",
    options: [
      [R, "Check in with the rep privately today before anything about the review happens."],
      [S, "Ask the buyer for a short debrief to learn what really decided it."],
      [E, "Prepare a clear timeline of the deal for Friday with key moments and choices."],
      [I, "Address the pricing talk in the group chat and set the tone for Friday."],
    ],
  },
  {
    slug: "rival-undercuts-price",
    title: "A rival came in 30 percent cheaper",
    category: "renewal-and-growth",
    pressures: ["opportunity", "conflict"],
    happening:
      "Your biggest prospect this quarter just told your rep that a rival offered the same scope for 30 percent less. They want your best price by Friday. The buyer also mentioned they're opening two new sites next year, which could double the deal. Your pricing desk says you can go down 10 percent at most without a special approval that takes a week. What would you do?",
    involved: "The buyer, your rep, and the pricing desk.",
    stakes: "A deal this quarter and a possible larger deal next year.",
    success: "You win on terms you can sustain, or walk away for good reasons.",
    constraints: "Friday deadline, and deeper discounts need a week of approval.",
    options: [
      [S, "Work out what the rival's offer leaves out and where you really differ."],
      [E, "Start the special approval today with the full numbers in case it's needed."],
      [I, "Reframe the deal around the two new sites with a multi-year offer this week."],
      [R, "Meet the buyer to learn what matters beyond price and who else decides."],
    ],
  },
  {
    slug: "rep-oversells-roadmap",
    title: "A rep is selling features that don't exist",
    category: "ethics-and-trust",
    pressures: ["ethics", "conflict"],
    happening:
      "Listening to a recorded demo, you hear your top rep tell a prospect that a feature \"ships next month.\" The product group says it's not scheduled. He's closed more than anyone this year, and other reps look up to him. The prospect's decision meeting is next Tuesday, and he's expecting a signature. When you mention it in passing, he says everyone does it. What would you do?",
    involved: "Your top rep, the prospect, and the product group.",
    stakes: "A customer's trust, your rep's integrity, and the example it sets.",
    success: "The prospect decides with accurate facts, and the rep knows where the line is.",
    constraints: "The decision meeting is Tuesday, and he's your strongest performer.",
    options: [
      [I, "Tell the rep clearly today that he must correct it with the prospect before Tuesday."],
      [R, "Sit down with him to understand the pressure behind it and agree how to fix it."],
      [S, "Find out what the prospect actually needs and whether today's product covers it."],
      [E, "Write up what was said, set expectations for all demos, and follow up in writing."],
    ],
  },
  {
    slug: "partner-channel-clash",
    title: "A partner is chasing your rep's deal",
    category: "conflict-and-alignment",
    pressures: ["conflict", "resources"],
    happening:
      "A reseller partner registered a deal for an account your rep has worked directly for four months. Under the partner program, the reseller gets credit and a margin if their registration stands. Your rep is furious and wants it overturned. The partner manager says the partner is key to your region's growth plan. The customer has told both sides they want one point of contact. A decision is due from channel operations next Wednesday. What would you do?",
    involved: "Your rep, the reseller, the partner manager, and channel operations.",
    stakes: "Your rep's commission, a key partner's goodwill, and the customer's experience.",
    success: "The customer has one clear contact, and both sides see the outcome as fair.",
    constraints: "The rules favor registration, and the decision is out of your hands.",
    options: [
      [E, "Pull the deal history and timeline together for channel operations by Monday."],
      [S, "Look at how deals like this have been settled before and what precedent applies."],
      [R, "Get the rep and the partner on one call to find a shared way forward."],
      [I, "Make the case to channel operations for a split that keeps the partner engaged."],
    ],
  },
  {
    slug: "whale-inbound-small-crew",
    title: "A huge inbound lead and no one free",
    category: "renewal-and-growth",
    pressures: ["opportunity", "resources"],
    happening:
      "A global company filled out your website form asking about a deal for 5,000 users, ten times your average deal. They want a demo next week and a proposal within a month. Your four reps are each carrying full pipelines, and the solutions engineer is booked for two weeks. Your director says this one is yours to figure out but can't add people. What would you do?",
    involved: "Your four reps, the solutions engineer, your director, and the prospect.",
    stakes: "A potentially record deal and the rest of your crew's pipeline.",
    success: "The prospect gets a strong first impression without other deals slipping.",
    constraints: "No extra people, and the solutions engineer is booked.",
    options: [
      [R, "Ask which rep is most excited by it and support them in taking it on."],
      [S, "Qualify the lead first to see if the 5,000-user deal is real and well funded."],
      [I, "Lead the first call yourself and set the tone for a large, serious partnership."],
      [E, "Rebalance your reps' pipelines this week so someone has real time for it."],
    ],
  },
  {
    slug: "new-pricing-rollout",
    title: "New pricing lands mid-quarter",
    category: "change-and-adoption",
    pressures: ["change", "ambiguity"],
    happening:
      "Your company announced a new pricing model that starts in 30 days, moving from per-user to usage-based. Your reps have 22 open deals quoted on the old model, and the guidance on which ones can keep old pricing is two paragraphs long and vague. Three customers have already called asking whether their quotes are still valid. Your reps are asking you in every one-on-one. What would you do this week?",
    involved: "Your reps, 22 open deals, pricing operations, and the customers who called.",
    stakes: "Open deals, customer confidence, and your reps' earnings.",
    success: "Every open deal has a clear pricing answer, and reps can explain the change.",
    constraints: "The guidance is vague, and you don't set pricing policy.",
    options: [
      [E, "List all 22 deals with their likely treatment and get pricing operations to confirm."],
      [I, "Ask pricing operations for a firm rule on open quotes and push for it this week."],
      [R, "Call the three worried customers yourself to reassure them while you get answers."],
      [S, "Model how usage pricing changes the value of your biggest deals before advising reps."],
    ],
  },
  {
    slug: "billing-error-angry-buyer",
    title: "Billed twice, and furious",
    category: "customer-escalation",
    pressures: ["time", "failure"],
    happening:
      "A customer your rep signed last month was billed twice, $84,000 total, and their CFO just emailed your CEO, copying you. The billing group says a refund takes 10 business days. Your rep is on vacation until Monday. The CFO's email says they are \"reconsidering the partnership\" and wants a call today. What would you do in the next two hours?",
    involved: "The customer's CFO, your CEO, the billing group, and your absent rep.",
    stakes: "A new customer's trust and your CEO's view of how you handle problems.",
    success: "The CFO hears from a person today with a clear fix and timeline.",
    constraints: "Refunds take 10 days, and the rep who knows the account is away.",
    options: [
      [I, "Call the CFO yourself within the hour and own the mistake on behalf of the company."],
      [E, "Get billing to confirm the refund date in writing before you call the CFO."],
      [S, "Check how the double charge happened so you can explain it won't recur."],
      [R, "Reach your rep briefly for background on the CFO and what matters to them."],
    ],
  },
];

const ENGINEERING: Draft[] = [
  {
    slug: "friday-production-incident",
    title: "Production breaks at 4:30 on a Friday",
    category: "delivery-under-pressure",
    pressures: ["time", "failure"],
    happening:
      "At 4:30 p.m. on Friday, error rates on checkout jump to 18 percent right after a release went out. The engineer who shipped it has already left for a flight. Rolling back would also remove a fix that sales promised a customer for Monday. The on-call engineer is two months into the job and pinging you every few minutes. Support says complaints are coming in. What would you do in the next 30 minutes?",
    involved: "The on-call engineer, support, sales, and the engineer on a flight.",
    stakes: "Revenue lost every minute and a promise made to a customer.",
    success: "Checkout recovers fast, and everyone knows what happened and what's next.",
    constraints: "The author is unreachable, and rollback removes a promised fix.",
    options: [
      [S, "Look at the logs with the on-call engineer to pin down what changed and why."],
      [E, "Roll back now, open an incident channel, and post updates every 15 minutes."],
      [I, "Call the sales lead and reset the customer promise so rollback is an easy call."],
      [R, "Get on a call with the on-call engineer, stay calm, and work it through together."],
    ],
  },
  {
    slug: "tech-debt-vs-features",
    title: "Pay down debt or ship the feature",
    category: "planning-and-priorities",
    pressures: ["conflict", "resources"],
    happening:
      "Planning for next quarter is Thursday. Your senior engineers want six weeks to rework a fragile payments module that caused three incidents this year. The product manager has a feature committed to a large customer for the same window. You have seven engineers, and doing both means each slips. Both sides have sent you long documents arguing their case. What would you bring to Thursday's planning meeting?",
    involved: "Your senior engineers, the product manager, and the customer waiting on the feature.",
    stakes: "System stability and a customer commitment.",
    success: "A plan both sides understand and can live with, and fewer incidents.",
    constraints: "Seven engineers, one quarter, and a commitment already made.",
    options: [
      [E, "Lay out a week-by-week plan showing what each option costs in time and people."],
      [R, "Bring the product manager and senior engineers together to hear each other first."],
      [I, "Go to planning with a clear call and the reasons, ready to defend it."],
      [S, "Look for the part of the rework that cuts most risk and fits beside the feature."],
    ],
  },
  {
    slug: "security-flaw-found",
    title: "A security flaw nobody else has noticed",
    category: "ethics-and-trust",
    pressures: ["ethics", "time"],
    happening:
      "During a code review, an engineer on your crew finds that customer export files have been readable without sign-in for about three weeks. There's no sign anyone used it, but logs only go back ten days. A major release is scheduled for tomorrow morning and your director is eager to ship. The security group's on-call contact hasn't replied to a message sent 40 minutes ago. What would you do right now?",
    involved: "The engineer who found it, your director, and the security group.",
    stakes: "Customer data, legal duties, and a release the company wants out.",
    success: "The gap is closed, the right people know, and nothing is hidden.",
    constraints: "Logs are incomplete, and security hasn't answered yet.",
    options: [
      [R, "Thank the engineer, keep them close, and work through the next steps together."],
      [I, "Call your director now and say plainly that the release waits until this is handled."],
      [S, "Work out what was exposed, for how long, and what the logs can still show."],
      [E, "Ship a fix to close the gap tonight and log every step for the security review."],
    ],
  },
  {
    slug: "framework-migration",
    title: "Moving to a new framework mid-year",
    category: "change-and-adoption",
    pressures: ["change", "ambiguity"],
    happening:
      "The architecture group has decided every service must move to a new framework within nine months. Half your engineers are excited; the other half think the old one works fine and see this as busywork. The guidance is a single slide, and no one has migrated a service like yours yet. Your roadmap is already full. Your first check-in with the architecture group is in two weeks. What would you do to get started?",
    involved: "Your engineers, the architecture group, and your product partners.",
    stakes: "A required change, your roadmap, and your engineers' morale.",
    success: "A realistic migration plan exists, and skeptics feel heard.",
    constraints: "Thin guidance, a full roadmap, and a mandate you can't change.",
    options: [
      [I, "Name a migration lead from the excited half and let them rally the rest."],
      [S, "Run a small trial on one service to learn what the move really involves."],
      [E, "Break the migration into phases and fit them into the roadmap with dates."],
      [R, "Talk one-on-one with the skeptics to understand what worries them about it."],
    ],
  },
  {
    slug: "code-review-friction",
    title: "Code reviews are turning sharp",
    category: "conflict-and-alignment",
    pressures: ["conflict", "failure"],
    happening:
      "A senior engineer has left more than 60 comments on a newer engineer's pull request, some of them blunt, like \"this is wrong, again.\" The newer engineer messaged you saying she dreads opening reviews and has started working late to avoid them. The senior engineer says he's just keeping quality high and that the last outage came from code like this. The pull request has been open for eight days. What would you do?",
    involved: "A senior engineer, a newer engineer, and others who read the reviews.",
    stakes: "Code quality, a newer engineer's growth, and how people treat each other.",
    success: "The code gets merged at a good standard, and reviews feel safe again.",
    constraints: "Both have a point, and others are watching how you handle it.",
    options: [
      [S, "Read the full review thread to see which comments are about real risk."],
      [R, "Meet each of them separately to hear how they see the situation."],
      [E, "Set clear review norms for tone and turnaround and share them with everyone."],
      [I, "Tell the senior engineer directly that the tone has to change, starting today."],
    ],
  },
  {
    slug: "on-call-burnout",
    title: "The on-call rotation is wearing people down",
    category: "people-and-growth",
    pressures: ["resources", "failure"],
    happening:
      "Your rotation of five engineers was paged 47 times last month, mostly at night, and a third were false alarms. Two engineers have mentioned feeling exhausted, and one asked to come off the rotation. Leadership says no new hires this half. A big launch next month will likely add more alerts. In your one-on-ones this week, three people raised it. What would you do over the next month?",
    involved: "Five on-call engineers, leadership, and the groups that own the noisy alerts.",
    stakes: "Your engineers' health, retention, and how fast real problems get fixed.",
    success: "Pages drop, people rest, and nobody burns out before the launch.",
    constraints: "No new hires, and the launch will add alerts.",
    options: [
      [E, "Sort last month's 47 pages by cause and fix or silence the noisy ones first."],
      [I, "Make the case to leadership for a quieter launch or temporary help from another group."],
      [R, "Ask each engineer what a sustainable rotation would look like for them."],
      [S, "Study the alert patterns to find which systems cause most of the night pages."],
    ],
  },
  {
    slug: "customer-bug-escalation",
    title: "A big customer hits a bug in a demo",
    category: "customer-escalation",
    pressures: ["time", "failure"],
    happening:
      "A large customer hit a data-sync bug during their board demo this morning. Their CTO emailed your vice president, who forwarded it to you with one line: \"Need a plan by 3.\" It's 11 a.m. Your engineers can reproduce the bug only sometimes. The fix might touch code owned by another engineering group that's in the middle of its own release. What would you do before the plan is due this afternoon?",
    involved: "The customer's CTO, your vice president, your engineers, and another engineering group.",
    stakes: "A large customer's confidence and your vice president's trust.",
    success: "A credible plan with owners and dates is on your vice president's desk by 3 p.m.",
    constraints: "The bug is intermittent, and the code is shared with a busy group.",
    options: [
      [R, "Call the other group's lead now and ask how you can work on this together."],
      [S, "Look for what's different in the failing cases before promising any fix."],
      [I, "Send your vice president a short note now setting expectations for the 3 p.m. plan."],
      [E, "Assign two engineers to reproduce it and one to draft a workaround by noon."],
    ],
  },
  {
    slug: "vague-requirements",
    title: "Build it by next month, details to follow",
    category: "planning-and-priorities",
    pressures: ["ambiguity", "time"],
    happening:
      "A business leader asked your group to build a new partner dashboard for a launch in five weeks. The request is three sentences long. Two meetings to clarify it ended without decisions, and the leader is traveling with spotty email. Your engineers are already asking what data sources to use. A product manager hasn't been assigned yet. What would you do this week?",
    involved: "The business leader, your engineers, and whoever ends up owning the product.",
    stakes: "A launch date and a lot of work that could be built wrong.",
    success: "Your engineers build the right thing, and the launch stays on track.",
    constraints: "Five weeks, no product manager, and a hard-to-reach requester.",
    options: [
      [S, "Sketch two or three possible versions and the questions each one raises."],
      [E, "Start building the parts that are certain and track open questions in one list."],
      [R, "Find people near the leader who know what partners actually need from it."],
      [I, "Send the leader a short draft of what you'll build unless they say otherwise by Friday."],
    ],
  },
  {
    slug: "ai-coding-tools-rollout",
    title: "A new AI coding assistant arrives",
    category: "change-and-adoption",
    pressures: ["change", "opportunity"],
    happening:
      "Your company just licensed an AI coding assistant for every engineer. Leadership wants a report in 60 days on how it's changing delivery speed. Two of your engineers already use it constantly; three refuse, worried about code quality and their jobs. Last week a pull request with generated code slipped past review and broke a test environment. What would you do over the next two months?",
    involved: "Your engineers, leadership, and the people who review code.",
    stakes: "A real chance to speed up work, code quality, and people's trust.",
    success: "People use it where it helps, quality holds, and the report is honest.",
    constraints: "Sixty days, mixed feelings, and one bad incident already.",
    options: [
      [E, "Set simple review rules for generated code and track results weekly for the report."],
      [R, "Have open conversations about job worries and listen before asking anyone to change."],
      [S, "Run a small comparison on real tasks to learn where it truly helps."],
      [I, "Ask the two heavy users to show the others how they use it well."],
    ],
  },
  {
    slug: "prototype-could-be-product",
    title: "A side project could become a product",
    category: "renewal-and-growth",
    pressures: ["opportunity", "resources"],
    happening:
      // wording-ok: scenario prose about a character in the story, not a reading of a crawler
      "During a two-day internal hack event, three of your engineers built a tool that cut a support task from 20 minutes to two. Support leaders love it and want it in production. Sales thinks customers would pay for it. But your roadmap is full through next quarter, and the code is rough. Your director asked what you think by Monday. What would you recommend?",
    involved: "Three engineers, support leaders, sales, and your director.",
    stakes: "A promising product idea and the work already promised.",
    success: "The idea gets a fair shot without breaking current commitments.",
    constraints: "A full roadmap, rough code, and a Monday answer.",
    options: [
      [I, "Pitch your director to give it a small funded pilot starting next month."],
      [S, "Estimate what it would take to harden it and the value it could bring."],
      [R, "Celebrate the three engineers and ask what they'd want to happen next."],
      [E, "Plan a two-week cleanup sprint and test it with one support group first."],
    ],
  },
  {
    slug: "missed-estimate",
    title: "The estimate was off by six weeks",
    category: "delivery-under-pressure",
    pressures: ["failure", "conflict"],
    happening:
      "Three months ago your group estimated a project at eight weeks. It's week ten, and a candid review this morning shows six more weeks of work. The product manager feels blindsided and has told her leader the delay is engineering's fault. Your engineers say the scope doubled after kickoff. The next status meeting with leadership is tomorrow at 10. What would you do?",
    involved: "Your engineers, the product manager, and her leader.",
    stakes: "A late project, trust between groups, and how your crew is seen.",
    success: "Leadership hears one honest story and a plan both groups support.",
    constraints: "The meeting is tomorrow, and the blame is already flowing.",
    options: [
      [R, "Meet the product manager today to agree on one shared account before tomorrow."],
      [S, "Trace where the six weeks came from, scope or estimates, using the history."],
      [E, "Prepare a revised plan with milestones and the trade-offs that could shorten it."],
      [I, "Open tomorrow's meeting by owning your part and stating the new date with confidence."],
    ],
  },
];

const OPERATIONS: Draft[] = [
  {
    slug: "ticket-backlog-spike",
    title: "The queue tripled overnight",
    category: "delivery-under-pressure",
    pressures: ["time", "resources"],
    happening:
      "A product update went out last night, and by 9 a.m. the support queue has 1,400 open tickets, three times normal. Average wait time is now six hours against a two-hour target. Two of your 12 agents are on planned leave, and the product group hasn't confirmed whether the update caused the issue. Your director wants a recovery plan by noon. What would you do in the next three hours?",
    involved: "Your agents, the product group, and your director.",
    stakes: "Service targets, customer patience, and your agents' stamina.",
    success: "Wait times fall steadily, and customers know what's going on.",
    constraints: "Two agents out, and the cause isn't confirmed yet.",
    options: [
      [E, "Sort tickets by issue, open a fast lane for the common one, and staff it."],
      [I, "Push the product group for a public status note so customers stop opening new tickets."],
      [S, "Sample a hundred tickets to see what's really driving the surge."],
      [R, "Check in with your agents, set a sustainable pace, and keep spirits up through the day."],
    ],
  },
  {
    slug: "new-ticketing-system",
    title: "The new system goes live in two weeks",
    category: "change-and-adoption",
    pressures: ["change", "failure"],
    happening:
      "Your company is replacing its ticketing system in two weeks. In last week's test run, agents took 40 percent longer to close tickets, and two reports were missing data. Your most experienced agent says the new tool is worse and has convinced others. The vendor says the problems are training issues. The go-live date was set by the operations vice president. What would you do before launch?",
    involved: "Your agents, the vendor, and the operations vice president.",
    stakes: "Service levels during the switch and your agents' trust in the change.",
    success: "The switch happens with a short, managed dip and agents ready for it.",
    constraints: "A fixed date, a skeptical senior agent, and real test problems.",
    options: [
      [S, "Pinpoint which steps slowed agents down and whether training or the tool is at fault."],
      [I, "Bring the test results to the vice president and argue for a phased launch."],
      [R, "Ask your most experienced agent to help shape training based on what she found."],
      [E, "Set up daily practice sessions and a cheat sheet for the five most common tasks."],
    ],
  },
  {
    slug: "vip-skips-the-line",
    title: "An executive wants a friend's ticket moved up",
    category: "customer-escalation",
    pressures: ["conflict", "ethics"],
    happening:
      "A senior executive at your company forwards you a ticket from a friend who runs a small customer account, asking you to \"take care of it today.\" The ticket is 18th in a queue of customers with the same issue, some waiting three days. Your agents follow a strict first-come order, and they will notice if this one jumps ahead. The executive is copied on everything. What would you do?",
    involved: "The executive, the friend's company, your agents, and the customers waiting.",
    stakes: "Fairness to customers, your agents' trust, and your standing with the executive.",
    success: "The ticket is handled in a way you'd be comfortable explaining to everyone.",
    constraints: "The executive outranks you, and your agents watch the queue.",
    options: [
      [I, "Reply to the executive explaining the queue and when this ticket will be reached."],
      [E, "Speed up the whole queue for this issue so every customer is served sooner."],
      [R, "Call the executive to understand what's behind the ask before you reply."],
      [S, "Check whether this ticket has any real urgency the queue order is missing."],
    ],
  },
  {
    slug: "gaming-the-metric",
    title: "The numbers look good for the wrong reasons",
    category: "ethics-and-trust",
    pressures: ["ethics", "ambiguity"],
    happening:
      "Your crew's first-reply time improved from four hours to 40 minutes this month, and your director praised it in a leadership email. Looking closer, you find some agents now send a quick placeholder reply to start the clock, then leave the ticket for days. Nobody told them to, and the policy doesn't forbid it. Customer satisfaction scores dipped slightly. What would you do?",
    involved: "Your agents, your director, and customers waiting on real answers.",
    stakes: "Honest reporting, customer outcomes, and your agents' trust in you.",
    success: "Metrics reflect real service, and agents understand what good looks like.",
    constraints: "The praise is public, and the practice isn't against any rule.",
    options: [
      [R, "Talk with the agents involved to learn why they started doing it."],
      [E, "Add resolution time to the dashboard and change the reply rule this week."],
      [I, "Tell your director the true picture before the praise spreads further."],
      [S, "Dig into the data to see how many tickets are affected and the real trend."],
    ],
  },
  {
    slug: "holiday-coverage",
    title: "Everyone wants the same week off",
    category: "planning-and-priorities",
    pressures: ["resources", "conflict"],
    happening:
      "Eight of your 14 agents have asked for the last week of December off. You need at least eight people working to meet service targets. Two agents worked that week last year and say it's someone else's turn. One agent has family traveling from overseas. There's no written policy, and requests are due to payroll by Friday. What would you do?",
    involved: "Your 14 agents and payroll.",
    stakes: "Service coverage, fairness, and goodwill going into the new year.",
    success: "Coverage is met, and people see the decision as fair.",
    constraints: "No policy, a Friday deadline, and needs that compete.",
    options: [
      [E, "Create a clear rotation rule and apply it to every request this year."],
      [R, "Hold a group discussion where people talk through needs and trade among themselves."],
      [S, "Look at last year's ticket volume to see how many agents that week truly needs."],
      [I, "Decide the schedule yourself today and explain the reasoning to everyone."],
    ],
  },
  {
    slug: "vendor-outage",
    title: "A vendor is down and nobody knows when it's back",
    category: "delivery-under-pressure",
    pressures: ["failure", "ambiguity"],
    happening:
      "Your shipping vendor's system has been down since 6 a.m., and 3,000 orders are stuck. The vendor's status page says \"investigating\" and their account manager isn't answering. A backup vendor exists, but switching takes four hours of setup and costs 30 percent more. Customer service is fielding angry calls, and two large retail customers have emailed asking for delivery dates. It's 10 a.m. What would you do?",
    involved: "The shipping vendor, a backup vendor, customer service, and finance.",
    stakes: "Thousands of orders, delivery promises, and extra cost.",
    success: "Orders move again, and customers get honest updates.",
    constraints: "No word from the vendor, and the backup costs more.",
    options: [
      [S, "Weigh the cost of waiting against switching, using hourly order volume."],
      [E, "Start the backup vendor setup now in parallel so you can switch if needed."],
      [R, "Keep customer service informed hourly and support them through the angry calls."],
      [I, "Escalate to the vendor's leadership by phone and demand a firm recovery time."],
    ],
  },
  {
    slug: "process-improvement-pitch",
    title: "An agent has an idea that could save hours",
    category: "change-and-adoption",
    pressures: ["opportunity", "change"],
    happening:
      "One of your quieter agents emails you a two-page proposal: a set of saved replies and a triage rule that she believes would cut handling time by 25 percent. She tested it on her own tickets for two weeks. Adopting it would change how all 20 agents work, and some of them like the current process. Your manager says you can try anything that doesn't hurt this month's numbers. What would you do?",
    involved: "The agent who proposed it, your 20 agents, and your manager.",
    stakes: "Real time savings, an agent's engagement, and this month's numbers.",
    success: "The idea gets a fair test, and the agent sees it taken seriously.",
    constraints: "Some agents resist change, and this month's numbers must hold.",
    options: [
      [R, "Meet her to hear how she built it and ask how she'd like to be involved."],
      [S, "Check her two weeks of results against similar tickets to see if it holds up."],
      [I, "Have her present it at the next all-hands and invite volunteers to try it."],
      [E, "Run a three-week pilot with five agents and clear measures before any wider change."],
    ],
  },
  {
    slug: "agent-quality-slipping",
    title: "A reliable agent's quality is slipping",
    category: "people-and-growth",
    pressures: ["failure"],
    happening:
      "One of your longest-serving agents used to have the highest quality scores. Over the last six weeks, his scores dropped from 95 to 78, and two customers complained about curt replies. He hasn't mentioned anything, and he's still fast. Another agent hinted that he's dealing with something at home. Your quality review with your director is in two weeks. What would you do?",
    involved: "The agent, a colleague who hinted at trouble, and your director.",
    stakes: "A valued agent's well-being, service quality, and customer trust.",
    success: "He feels supported, and his quality recovers.",
    constraints: "He hasn't raised anything, and the review is in two weeks.",
    options: [
      [I, "Name the drop directly in your next one-on-one and set a clear goal together."],
      [S, "Look at which ticket types and times of day his scores fall."],
      [R, "Ask him privately how he's doing and listen before raising the scores."],
      [E, "Set a short weekly quality check with him and track progress over a month."],
    ],
  },
  {
    slug: "handoff-blame",
    title: "Tickets keep falling between two groups",
    category: "conflict-and-alignment",
    pressures: ["conflict", "ambiguity"],
    happening:
      "Billing issues are supposed to move from your support crew to the finance operations group. Last month, 60 tickets sat unassigned for over a week because each side thought the other owned them. A customer posted about it publicly. The finance operations manager says your agents send incomplete tickets. Your agents say finance ignores them. Your two directors meet next Thursday. What would you do before then?",
    involved: "Your agents, the finance operations manager, and both directors.",
    stakes: "Customers stuck in limbo and trust between two groups.",
    success: "Every billing ticket has a clear owner, and the groups work together.",
    constraints: "You don't manage finance operations, and blame is mutual.",
    options: [
      [E, "Draft a simple handoff checklist and a 48-hour rule for unclaimed tickets."],
      [I, "Brief your director with the facts so the Thursday meeting ends in a decision."],
      [S, "Review the 60 tickets to see where each handoff actually broke down."],
      [R, "Invite the finance operations manager to lunch to work it out together."],
    ],
  },
  {
    slug: "budget-cut-headcount",
    title: "Budget cut by 15 percent",
    category: "planning-and-priorities",
    pressures: ["resources", "change"],
    happening:
      "Finance has told you that next year's operations budget will be 15 percent lower. You can't fill two open roles, and overtime is capped. Ticket volume is forecast to rise 10 percent. Your director wants a plan in three weeks showing which services you'll keep, change or stop. Your agents have heard rumors and are anxious. What would you do?",
    involved: "Finance, your director, and your agents.",
    stakes: "Service levels, workload, and morale through a lean year.",
    success: "A realistic plan that protects what matters most, and people know what's coming.",
    constraints: "Less money, more volume, and three weeks to plan.",
    options: [
      [R, "Hold an open meeting with your agents to share what you know and hear concerns."],
      [E, "List every service with its cost and volume and rank what to keep."],
      [I, "Make the case to your director for which services the company can't afford to cut."],
      [S, "Look for automation and self-help options that could absorb the extra volume."],
    ],
  },
  {
    slug: "self-service-window",
    title: "A chance to build self-service",
    category: "renewal-and-growth",
    pressures: ["opportunity", "time"],
    happening:
      "The web group has a six-week gap in its schedule and offered to build a help center for your customers, but only if you give them the top 30 questions and answers by next Friday. Your data shows 35 percent of tickets are repeat questions. Your agents are stretched, and writing good answers takes time. If you pass, the next opening is next year. What would you do?",
    involved: "The web group, your agents, and your customers.",
    stakes: "A lasting cut in repeat tickets, or a missed chance for a year.",
    success: "Thirty strong answers are ready on time, and the help center launches.",
    constraints: "One week, stretched agents, and no extra budget.",
    options: [
      [S, "Pull the data to find which 30 questions drive the most ticket volume."],
      [R, "Ask agents who enjoy writing to volunteer and support them with time off the queue."],
      [E, "Split the 30 answers across agents with daily targets and a review on Thursday."],
      [I, "Convince your director to accept a short dip in service for a week to free time."],
    ],
  },
];

const PROGRAM: Draft[] = [
  {
    slug: "launch-date-slipping",
    title: "The launch date is slipping, and marketing already announced it",
    category: "delivery-under-pressure",
    pressures: ["time", "failure"],
    happening:
      "Marketing announced your product launch for March 15 at a public event last week. Today the engineering lead tells you two key features won't be ready until early April, and testing found 23 open bugs, five of them severe. The marketing director doesn't know yet. Your weekly leadership update goes out tomorrow morning. What would you do before it goes out?",
    involved: "The engineering lead, the marketing director, and leadership.",
    stakes: "A public launch date, customer expectations, and your credibility.",
    success: "Leadership gets an honest picture and real options before the update goes out.",
    constraints: "The date is public, and the update is tomorrow.",
    options: [
      [E, "Build a revised plan with what can ship on March 15 and what follows."],
      [R, "Call the marketing director tonight so they hear it from you first."],
      [S, "Work through options, like a partial launch or a slip, with the costs of each."],
      [I, "Lead the update with the risk and a recommendation leaders can act on."],
    ],
  },
  {
    slug: "two-executives-disagree",
    title: "Two executives want opposite things",
    category: "conflict-and-alignment",
    pressures: ["conflict", "ambiguity"],
    happening:
      "You run a program sponsored by two vice presidents. This week one emailed asking you to prioritize the enterprise version; an hour later, the other asked you to put everything into the small-business version. Both believe the other agrees with them. Your engineers need direction by Monday to plan the next sprint. Neither vice president has replied to your request for a joint meeting. What would you do?",
    involved: "Two vice presidents and your engineers.",
    stakes: "The program's direction and weeks of engineering effort.",
    success: "One clear direction both sponsors back, set before the sprint starts.",
    constraints: "Both outrank you, and Monday is close.",
    options: [
      [S, "Lay out what each choice means for customers, revenue and the timeline."],
      [I, "Send both vice presidents one note naming the conflict and asking for a decision."],
      [E, "Plan the next sprint around work both versions need while you wait."],
      [R, "Meet each vice president one-on-one to understand what's driving their ask."],
    ],
  },
  {
    slug: "scope-creep",
    title: "Just one more feature",
    category: "planning-and-priorities",
    pressures: ["resources", "time"],
    happening:
      "Six weeks before release, the sales leader asks for an export feature a big prospect wants. Last month the support leader added two admin screens. Each ask seemed small, but your engineering lead says the release now has three weeks more work than people. The sponsor says \"just make it fit.\" The sales leader wants an answer by Wednesday. What would you do?",
    involved: "The sales leader, the support leader, your engineering lead, and the sponsor.",
    stakes: "The release date, quality, and how the program handles new asks.",
    success: "The release has a scope that fits, and stakeholders know how to request changes.",
    constraints: "No more people, a fixed date, and a sponsor who wants it all.",
    options: [
      [I, "Tell the sponsor clearly that something has to come out and recommend what."],
      [E, "Set up a simple change request process and run every new ask through it."],
      [R, "Meet the sales and support leaders together to agree on trade-offs as a group."],
      [S, "Rank every feature by customer value and effort to see what can move."],
    ],
  },
  {
    slug: "missing-dependency",
    title: "A partner group hasn't delivered",
    category: "delivery-under-pressure",
    pressures: ["conflict", "failure"],
    happening:
      "Your program depends on a data service another group promised by May 1. It's May 8, and the service isn't ready. Their manager says it's coming \"soon\" but won't give a date, and their engineers have been pulled onto another project. Your launch is June 15, and you need three weeks after the service arrives to finish. What would you do this week?",
    involved: "The other group's manager, their leadership, and your program's sponsor.",
    stakes: "Your launch date and the working trust between two groups.",
    success: "You get a real date or a workable plan B by the end of the week.",
    constraints: "You don't manage that group, and time is already short.",
    options: [
      [R, "Sit down with their manager to understand what pulled them away."],
      [S, "Look for a way to launch with a simpler version of the data service."],
      [I, "Raise it with both sponsors and ask them to settle priorities this week."],
      [E, "Write down exactly what you need and by when, and track it daily."],
    ],
  },
  {
    slug: "reorg-mid-program",
    title: "A reorganization in the middle of the program",
    category: "change-and-adoption",
    pressures: ["change", "ambiguity"],
    happening:
      "Halfway through a nine-month program, your company announces a reorganization. Your sponsor is moving to a new role, and two of the five groups you depend on will report to different leaders starting next month. Nobody has said whether the program continues as planned. People are asking you in hallways whether they should keep working on it. What would you do in the next two weeks?",
    involved: "Your outgoing sponsor, new leaders, and five contributing groups.",
    stakes: "Months of work and the momentum of everyone involved.",
    success: "The program has a confirmed sponsor and clear direction.",
    constraints: "You can't influence the reorganization, and answers are slow.",
    options: [
      [I, "Ask your outgoing sponsor to secure a named successor before they leave."],
      [S, "Assess which parts of the program still matter most under the new structure."],
      [R, "Meet each group's lead to hear their concerns and keep them connected."],
      [E, "Keep the current plan running and publish a weekly status to everyone involved."],
    ],
  },
  {
    slug: "green-status-red-reality",
    title: "Green on the dashboard, red underneath",
    category: "ethics-and-trust",
    pressures: ["ethics", "failure"],
    happening:
      "Your program has been reported \"green\" for eight weeks. Reviewing the details, you find a workstream lead has been marking tasks done before testing, and real progress is about 60 percent of what's reported. Leadership is using these numbers to plan a customer announcement next month. The lead is well liked and has been working long hours. What would you do?",
    involved: "The workstream lead, leadership, and the people planning the announcement.",
    stakes: "Honest reporting, a customer announcement, and a colleague's standing.",
    success: "Leadership sees the real status, and the lead is treated fairly.",
    constraints: "The announcement is being planned now, and the lead is respected.",
    options: [
      [S, "Verify the real status of every task before you say anything to anyone."],
      [R, "Talk privately with the lead first to understand what's been happening."],
      [E, "Change the reporting rules so a task counts only after it passes testing."],
      [I, "Tell leadership this week that the status was wrong and what it really is."],
    ],
  },
  {
    slug: "research-contradicts-roadmap",
    title: "Customer research says you're building the wrong thing",
    category: "planning-and-priorities",
    pressures: ["ambiguity", "opportunity"],
    happening:
      "Your research partner just shared results from 30 customer interviews. Most customers say the feature your group plans to build next quarter isn't a priority; instead they keep describing a problem with onboarding. The roadmap was approved by leadership two months ago, and engineering has already started design. The quarterly review is in three weeks, and your sponsor expects a progress update. What would you do?",
    involved: "Your research partner, engineering, and leadership.",
    stakes: "A quarter of engineering work and a possible better opportunity.",
    success: "Leadership decides with the new evidence in hand.",
    constraints: "The roadmap is approved, and design has started.",
    options: [
      [E, "Pause new design work for a week while you confirm the findings."],
      [I, "Bring the findings to leadership early and recommend changing course."],
      [S, "Study the interviews closely to understand the onboarding problem and its size."],
      [R, "Share the results with engineering first so they help shape what comes next."],
    ],
  },
  {
    slug: "pilot-wants-custom-build",
    title: "The pilot customer wants a custom version",
    category: "renewal-and-growth",
    pressures: ["opportunity", "conflict"],
    happening:
      "Your pilot customer, the largest possible buyer for your new product, says they'll sign a three-year deal if you build four custom features just for them. Sales is thrilled. Your engineering lead warns this could take eight weeks and pull the product away from other customers. The customer wants an answer in ten days, and two other customers are waiting on features already promised. What would you do?",
    involved: "The pilot customer, sales, and your engineering lead.",
    stakes: "A major deal and the product's direction.",
    success: "A decision that grows the product, not just one contract.",
    constraints: "Ten days, limited engineers, and strong pressure from sales.",
    options: [
      [S, "Check whether the four features would help other customers too."],
      [R, "Meet the customer to learn the real problem behind each feature request."],
      [I, "Offer the customer two features now and a clear path on the others."],
      [E, "Estimate each feature in detail with engineering before anyone commits."],
    ],
  },
  {
    slug: "new-pm-takes-over",
    title: "Handing a product area to someone new",
    category: "people-and-growth",
    pressures: ["resources", "change"],
    happening:
      "You've owned a product area for two years and are moving to a bigger program next month. A product manager who joined six months ago will take it over. She's sharp but hasn't led a release, and the next one is in seven weeks. Stakeholders keep messaging you instead of her. Your new program needs you full time in three weeks. What would you do?",
    involved: "The new product manager, your stakeholders, and your new program's sponsor.",
    stakes: "A smooth handover, a release, and a colleague's growth.",
    success: "She owns the area with confidence, and the release ships.",
    constraints: "Three weeks of overlap, and people still turn to you.",
    options: [
      [R, "Meet her weekly to coach her through the hardest decisions as they come up."],
      [E, "Write a handover document with open decisions, contacts and risks."],
      [I, "Tell stakeholders clearly that she owns decisions now and redirect every question."],
      [S, "Walk her through the past decisions and why they were made."],
    ],
  },
  {
    slug: "retro-turns-to-blame",
    title: "The retrospective turned into finger-pointing",
    category: "conflict-and-alignment",
    pressures: ["conflict", "failure"],
    happening:
      "Last week's release caused a two-day outage for 15 percent of users. In today's retrospective, the testing lead and the engineering lead began blaming each other, and the meeting ended with no actions. Afterward, three people messaged you privately with their own versions. Leadership wants a summary of root causes and fixes by Friday, and the next release is in three weeks. What would you do?",
    involved: "The testing lead, the engineering lead, the others in the retrospective, and leadership.",
    stakes: "Learning from the outage and trust between the two groups.",
    success: "Leadership gets a credible summary, and the groups move forward together.",
    constraints: "Friday deadline, and the main voices are at odds.",
    options: [
      [I, "Restart the discussion with clear ground rules that the goal is fixes, not fault."],
      [E, "Build a factual timeline of the release from logs and tickets before meeting again."],
      [R, "Meet the two leads separately to ease the tension and hear each side."],
      [S, "Look for the deeper process gaps that let this happen, beyond either person."],
    ],
  },
  {
    slug: "adoption-low-after-launch",
    title: "Launched, but nobody's using it",
    category: "change-and-adoption",
    pressures: ["failure", "opportunity"],
    happening:
      // wording-ok: a marketing campaign, not the Campaign term
      "Your product launched eight weeks ago. Only 12 percent of eligible customers have tried it, against a target of 40 percent. Support tickets show confusion about setup, and two big customers say they didn't know it existed. Leadership asks in tomorrow's review whether to keep investing. Marketing has budget for one more campaign this quarter and wants your call today. What would you do?",
    involved: "Leadership, marketing, support, and eligible customers.",
    stakes: "The product's future and the investment already made.",
    success: "Leadership gets a clear plan to grow use, backed by evidence.",
    // wording-ok: a marketing campaign, not the Campaign term
    constraints: "One campaign left, and the review is tomorrow.",
    options: [
      [R, "Call five customers who tried it to hear what got in their way."],
      [S, "Find where users drop off during setup and what's behind it."],
      [E, "Fix the top three setup issues and ship the changes within two weeks."],
      [I, "Go into tomorrow's review with a clear ask for one more quarter to prove it."],
    ],
  },
];

const PEOPLE: Draft[] = [
  {
    slug: "top-performer-resigns",
    title: "Your best person just resigned",
    category: "people-and-growth",
    pressures: ["time", "change"],
    happening:
      "At 9 a.m. your strongest performer hands you a resignation letter. She's accepted an offer with a 20 percent raise and starts in three weeks. She leads two critical projects, and nobody else knows one of them well. HR says a counteroffer is possible but needs a director's approval by Thursday. Word will spread quickly. What would you do today?",
    involved: "Your top performer, HR, your director, and the rest of your people.",
    stakes: "Two critical projects and the morale of everyone watching.",
    success: "You make a thoughtful choice about the counteroffer, and both projects stay on track.",
    constraints: "Three weeks' notice, and approval is needed by Thursday.",
    options: [
      [R, "Sit with her today and ask what really led her to look elsewhere."],
      [I, "Make a strong case to your director for a counteroffer before Thursday."],
      [E, "Start a handover plan for both projects with dates and named backups."],
      [S, "Think through what her leaving reveals about pay and growth for others."],
    ],
  },
  {
    slug: "misconduct-report",
    title: "A report of inappropriate behavior",
    category: "ethics-and-trust",
    pressures: ["ethics", "time"],
    happening:
      "A junior employee tells you, visibly upset, that a senior colleague made repeated comments about her appearance during a client trip. She asks you to keep it between the two of you. The senior colleague is presenting to your biggest client tomorrow, with her in the room. Company policy requires managers to report concerns like this to HR. What would you do?",
    involved: "The junior employee, the senior colleague, and HR.",
    stakes: "An employee's safety and trust, and your duty as a manager.",
    success: "She feels supported and safe, and the concern goes through the right process.",
    constraints: "You can't promise secrecy, and the client meeting is tomorrow.",
    options: [
      [E, "Write down what she told you and report it to HR today as policy requires."],
      [R, "Thank her, explain honestly what you must do, and ask what support she needs."],
      [S, "Think through how tomorrow's meeting could be arranged to protect her."],
      [I, "Tell her plainly why you need to involve HR, and stand with her through it."],
    ],
  },
  {
    slug: "one-promotion-two-candidates",
    title: "One promotion, two strong candidates",
    category: "people-and-growth",
    pressures: ["conflict", "resources"],
    happening:
      "You have one senior promotion slot this cycle. Two of your people are ready: one has delivered the biggest results; the other quietly mentors everyone and holds the group together. Both have asked you about it in the last month. The calibration meeting is next Tuesday, and your director wants your pick with a written rationale. Whoever doesn't get it may leave. What would you do?",
    involved: "Two strong employees, your director, and the calibration panel.",
    stakes: "Two careers, fairness, and what the group learns is rewarded.",
    success: "A defensible choice, and both people know where they stand and what's next.",
    constraints: "One slot, a Tuesday deadline, and a written rationale.",
    options: [
      [S, "Compare both against the promotion criteria and see what the evidence shows."],
      [I, "Push your director for a second slot by making the case for both."],
      [R, "Talk with each candidate about their goals before you make your pick."],
      [E, "Write the rationale now and plan clear next steps for whoever waits."],
    ],
  },
  {
    slug: "layoff-announcement",
    title: "You have to announce layoffs",
    category: "change-and-adoption",
    pressures: ["change", "ethics"],
    happening:
      "Your company is reducing staff by 10 percent. Two people in your group of nine are affected, and you've been told on Monday under strict confidence. The announcement happens Thursday at 10 a.m. One of the affected people just asked you to approve a week of vacation next month. Another person, not affected, asks you directly in a one-on-one whether layoffs are coming. What would you do between now and Thursday?",
    involved: "Your nine people, HR, and leadership.",
    stakes: "People's livelihoods, your honesty, and trust after Thursday.",
    success: "People are treated with dignity, and you keep both confidence and integrity.",
    constraints: "Strict confidence until Thursday, and direct questions now.",
    options: [
      [I, "Ask HR to move the announcement earlier and explain why waiting causes harm."],
      [R, "Plan to meet each affected person in private with care and real time."],
      [E, "Prepare Thursday's details, from talking points to benefits facts, ahead of time."],
      [S, "Think through how the work will be reorganized so remaining people aren't overloaded."],
    ],
  },
  {
    slug: "return-to-office-mandate",
    title: "Back to the office three days a week",
    category: "change-and-adoption",
    pressures: ["change", "conflict"],
    happening:
      "Leadership announced that everyone must work from the office three days a week starting in six weeks. Three of your eight people were hired as fully remote; one lives two hours away. Two others say they'll start job hunting. Your director says exceptions are rare and need strong justification. People are waiting for you to say something at tomorrow's group meeting. What would you do?",
    involved: "Your eight people, your director, and HR.",
    stakes: "Retention, trust in leadership, and getting work done.",
    success: "People understand the policy and their options, and nobody leaves blindsided.",
    constraints: "The policy is set, and exceptions are rare.",
    options: [
      [S, "Look at each person's situation to see who might qualify for an exception."],
      [E, "Plan how in-office days will work, from schedules to meeting days and desks."],
      [I, "Make the case to your director for the three people hired as remote."],
      [R, "Meet each person to hear how this affects them before tomorrow's meeting."],
    ],
  },
  {
    slug: "underperformer-improvement-plan",
    title: "Months of missed goals",
    category: "people-and-growth",
    pressures: ["failure", "ambiguity"],
    happening:
      "One of your people has missed goals for four months in a row. You've given feedback twice, but the notes from those talks are thin. He says the goals were unclear and the workload unfair. HR suggests a formal improvement plan, which would start a 60-day clock. Two colleagues have quietly complained about picking up his work. What would you do this week?",
    involved: "The employee, HR, and two colleagues covering his work.",
    stakes: "His job, fairness to colleagues, and your own record as a manager.",
    success: "He gets a clear, fair chance to improve, and expectations are documented.",
    constraints: "Thin notes, a disputed workload, and HR's process.",
    options: [
      [R, "Have an honest conversation to understand what's getting in his way."],
      [E, "Write clear goals with dates and support, and review them weekly with him."],
      [S, "Look at whether his goals and workload really were out of line with others."],
      [I, "Tell him plainly that this is serious and what must change in 60 days."],
    ],
  },
  {
    slug: "two-reports-feud",
    title: "Two of your people won't work together",
    category: "conflict-and-alignment",
    pressures: ["conflict"],
    happening:
      "Two senior people on your crew have stopped speaking after a disagreement in a design review last month. They now route work through others, and a project they share is two weeks behind. Each has come to you separately to complain about the other. Others are tiptoeing around them. The project's next deadline is in three weeks. What would you do?",
    involved: "Two senior employees and the people working around them.",
    stakes: "A late project and the atmosphere for everyone.",
    success: "They can work together professionally, and the project gets back on track.",
    constraints: "Both are valuable, and the deadline is near.",
    options: [
      [E, "Set clear shared goals and a weekly check-in for the project they share."],
      [I, "Tell both of them that this has to stop and what you expect by Friday."],
      [S, "Look into the original disagreement to see what's really unresolved."],
      [R, "Bring them together for a facilitated talk where each hears the other."],
    ],
  },
  {
    slug: "new-headcount-choice",
    title: "One new role to fill: what should it be?",
    category: "planning-and-priorities",
    pressures: ["resources", "opportunity"],
    happening:
      "Your director approved one new hire for your group, and the requisition must be written by the end of the month. Your senior people want another senior specialist to share the load. Data shows your biggest delays come from manual reporting that an analyst could fix. A talented contractor who knows your work well has asked whether there's a full-time role. What would you do?",
    involved: "Your senior people, your director, HR, and a contractor.",
    stakes: "Your group's capacity for the next two years.",
    success: "The role you choose solves the biggest problem and has backing from your people.",
    constraints: "One role, a month-end deadline, and competing views.",
    options: [
      [I, "Decide which role you believe in and make the case to your people and director."],
      [S, "Map where your group's time really goes to see which role pays off most."],
      [R, "Gather your senior people to talk through the options and decide together."],
      [E, "Draft job descriptions for two options and weigh cost and ramp-up time."],
    ],
  },
  {
    slug: "internal-client-complaint",
    title: "A department head is unhappy with your group",
    category: "customer-escalation",
    pressures: ["failure", "conflict"],
    happening:
      "The head of a department your group supports emails your director, copying you, saying your people are \"slow and hard to work with.\" He lists three missed deadlines from the last month. Two of them were caused by late requests from his own staff. Your people are upset after reading the email when it was forwarded around. Your director asks how you'll handle it. What would you do this week?",
    involved: "The department head, your director, and your people.",
    stakes: "A key internal partnership and your people's morale.",
    success: "The department head feels heard, the facts are clear, and your people feel backed.",
    constraints: "Some criticism is fair, some isn't, and your people are watching.",
    options: [
      [R, "Meet the department head to listen and understand what's frustrating him."],
      [S, "Review all three deadlines to see what happened and what was in your control."],
      [I, "Reply to him directly, owning what's fair and correcting what isn't, point by point."],
      [E, "Set up a shared request process with clear lead times for his department."],
    ],
  },
  {
    slug: "stretch-assignment",
    title: "A stretch role nobody is quite ready for",
    category: "people-and-growth",
    pressures: ["opportunity", "ambiguity"],
    happening:
      "Your director asks you to name someone to lead a six-month cross-company project. It's visible and could launch a career. Your most experienced person is overloaded. A rising junior person has asked for exactly this kind of chance, but has never led anything this large. Another person seems interested but hasn't said so. You need to give a name by Friday. What would you do?",
    involved: "Your director, your people, and the project's sponsors.",
    stakes: "A person's growth and a high-visibility project.",
    success: "Someone takes it on with a real chance to succeed and the support they need.",
    constraints: "A Friday deadline, an overloaded expert, and an untested junior.",
    options: [
      [E, "Write out what the role needs and the support you could give each candidate."],
      [R, "Talk with each interested person about what they'd want from it."],
      [S, "Think about how each choice affects the rest of your group for six months."],
      [I, "Put forward the junior person and convince your director to back them."],
    ],
  },
  {
    slug: "engagement-survey-drop",
    title: "Your survey scores dropped sharply",
    category: "change-and-adoption",
    pressures: ["failure", "time"],
    happening:
      "Your group's engagement survey results arrived this morning. Scores dropped from 78 to 61, with the lowest marks on \"I feel heard\" and \"workload is manageable.\" Comments are anonymous, but one says \"decisions are made without us.\" Your director wants an action plan in two weeks, and you share the results with your people in Thursday's meeting. What would you do?",
    involved: "Your people, your director, and HR.",
    stakes: "Trust, retention, and your credibility as a leader.",
    success: "Your people see real change based on what they said.",
    constraints: "Anonymous comments, a two-week plan, and a Thursday meeting.",
    options: [
      [I, "Open Thursday's meeting by owning the results and saying what you'll do first."],
      [S, "Study the results by question and comment to see what's really driving the drop."],
      [E, "Pick two changes, set dates, and report progress at every group meeting."],
      [R, "Hold small listening sessions so people can say what's behind the scores."],
    ],
  },
];

const GENERAL: Draft[] = [
  {
    slug: "reorg-rumors",
    title: "Rumors of a reorganization",
    category: "change-and-adoption",
    pressures: ["change", "ambiguity"],
    happening:
      "A rumor is spreading that your department will merge with another next quarter. Your manager says nothing has been decided and asks you not to speculate. Meanwhile, two of your people have started updating their resumes, and a key project stalled because nobody wants to make decisions that might be undone. Three people asked you about it this morning. What would you do this week?",
    involved: "Your people, your manager, and the other department.",
    stakes: "Momentum on key work and keeping good people.",
    success: "People keep working with confidence, and you're honest about what you know.",
    constraints: "No decision has been made, and you can't share speculation.",
    options: [
      [R, "Talk one-on-one with the two people job hunting to hear what worries them."],
      [E, "Restart the stalled project with clear decisions and dates for the next month."],
      [I, "Address the rumor openly in a group meeting and share what you can."],
      [S, "Think through what a merger might mean so you're ready for either outcome."],
    ],
  },
  {
    slug: "credit-taken",
    title: "Someone presented your person's work as their own",
    category: "ethics-and-trust",
    pressures: ["ethics", "conflict"],
    happening:
      "In yesterday's leadership meeting, a peer manager presented an analysis that one of your people built over three weeks. Your person's name wasn't mentioned, and leaders praised the peer. Your person found out from a colleague and messaged you, clearly hurt. The peer manager is someone you depend on for a big shared project next month. What would you do?",
    involved: "Your employee, the peer manager, and the leaders in the meeting.",
    stakes: "Your person's recognition and trust, and a key working partnership.",
    success: "Credit lands where it belongs, and the partnership survives.",
    constraints: "Leaders already saw the presentation, and you need the peer next month.",
    options: [
      [I, "Send leaders a short follow-up naming your person as the analysis author."],
      [R, "Talk privately with the peer manager about what happened and how to fix it."],
      [S, "Check how the analysis reached the peer before you assume bad intent."],
      [E, "Set up a simple practice of crediting authors on every shared deck from now on."],
    ],
  },
  {
    slug: "missed-deliverable",
    title: "You'll miss a deadline you promised",
    category: "delivery-under-pressure",
    pressures: ["failure", "time"],
    happening:
      "Your group promised a finance report to a vice president by Friday at noon. It's Wednesday, and a data source turned out to be wrong, invalidating two days of work. Fixing it properly will take until Tuesday. A rushed version could be ready Friday but with numbers you're not confident in. The vice president plans to use the report in a board prep meeting. What would you do?",
    involved: "Your group, the vice president, and the finance staff who supplied the data.",
    stakes: "A board meeting and your group's reputation for reliable work.",
    success: "The vice president gets numbers they can trust, and knows early about any delay.",
    constraints: "Two days left, a bad data source, and a fixed board date.",
    options: [
      [S, "Figure out which parts of the report are solid and which depend on bad data."],
      [R, "Check on your people, who just lost two days of work, before replanning."],
      [I, "Call the vice president today and recommend a partial report Friday, full on Tuesday."],
      [E, "Replan the next five days hour by hour to recover as much as possible."],
    ],
  },
  {
    slug: "budget-freeze",
    title: "Spending is frozen mid-project",
    category: "planning-and-priorities",
    pressures: ["resources"],
    happening:
      "Finance has frozen all new spending for the rest of the year. You're halfway through a project that needed a $40,000 software purchase next month and a contractor for eight weeks. Without them, the project can't finish as planned. Your manager asks for options by next Monday. Your people are worried their work will be wasted. What would you do?",
    involved: "Your manager, finance, your people, and the project's users.",
    stakes: "A half-finished project and months of effort.",
    success: "A realistic plan that keeps value from the work done so far.",
    constraints: "No new spending, and options are due Monday.",
    options: [
      [E, "Rescope the project to what's doable without the purchase and plan it out."],
      [I, "Make the case to finance for an exception based on the project's return."],
      [R, "Reassure your people and ask them for ideas on finishing without new spending."],
      [S, "Look for free or existing tools elsewhere in the company that could fill the gap."],
    ],
  },
  {
    slug: "internal-partner-complaint",
    title: "A partner group says you're blocking them",
    category: "customer-escalation",
    pressures: ["conflict", "failure"],
    happening:
      "A manager from a partner group emails your manager, copying you, saying your group has ignored their requests for six weeks and is now blocking their launch. You find that three of their requests were sent to an old shared inbox nobody checks. One request was declined for good reason, but nobody explained why. Your manager forwards it with \"Please handle.\" What would you do today?",
    involved: "The partner manager, your manager, and your people.",
    stakes: "A partner's launch and your group's reputation.",
    success: "The partner feels respected, their launch has a path, and the process gets fixed.",
    constraints: "The complaint is partly fair, and your manager is watching.",
    options: [
      [R, "Call the partner manager now to apologize for the silence and listen."],
      [E, "Pull all their requests into one list with status and a date for each."],
      [S, "Figure out how requests were lost and what else might be in that inbox."],
      [I, "Reply to the whole thread with a clear owner, a plan and a date."],
    ],
  },
  {
    slug: "new-tool-rollout",
    title: "A new collaboration tool nobody asked for",
    category: "change-and-adoption",
    pressures: ["change", "resources"],
    happening:
      "Your company is switching to a new project tracking tool next month. Your group has used spreadsheets for years and they work fine. Training is two hours, offered only on dates when half your people are at a conference. Leadership will start pulling reports only from the new tool in six weeks. Two people have already said they won't bother. What would you do?",
    involved: "Your people, the rollout leads, and leadership.",
    stakes: "Visibility of your work to leadership and your people's time.",
    success: "Your group is using the tool by the deadline with little lost time.",
    constraints: "Training dates clash, and some people are resistant.",
    options: [
      [I, "Explain why the switch matters for your group's visibility and ask everyone to commit."],
      [S, "Work out which parts of your spreadsheets map to the tool and which don't."],
      [E, "Set up a migration plan, moving one project per week, with a named owner."],
      [R, "Pair the two doubters with colleagues who are curious about the tool."],
    ],
  },
  {
    slug: "quiet-colleague-idea",
    title: "The quiet person had the best idea",
    category: "people-and-growth",
    pressures: ["opportunity"],
    happening:
      "In a planning meeting, the loudest voices debated two options for 40 minutes. Afterward, a quiet colleague sent you a short message with a third option that seems better than both. She said she didn't want to interrupt. A decision is due at next Tuesday's meeting. You've noticed she rarely speaks in groups but writes clear, thoughtful notes. What would you do?",
    involved: "The quiet colleague, the others in the meeting, and whoever makes the decision.",
    stakes: "A better decision and whether a valued voice gets heard.",
    success: "Her idea gets a fair hearing, and she feels more able to speak up.",
    constraints: "The meeting is Tuesday, and the debate is already heated.",
    options: [
      [S, "Test her option against the other two to see if it really holds up."],
      [E, "Change Tuesday's agenda so each option gets a written summary in advance."],
      [I, "Present her idea yourself on Tuesday and make sure she gets the credit."],
      [R, "Meet her before Tuesday and ask how she'd like her idea to be shared."],
    ],
  },
  {
    slug: "meeting-overload",
    title: "Your people are drowning in meetings",
    category: "planning-and-priorities",
    pressures: ["time", "resources"],
    happening:
      "Your people's calendars show an average of 24 hours of meetings a week. Deadlines are slipping, and two people told you they do their real work at night. Many meetings are recurring ones set up by other groups years ago. Your manager asks you to improve delivery without adding people. Next quarter's planning starts in two weeks. What would you do?",
    involved: "Your people, the groups that run the recurring meetings, and your manager.",
    stakes: "Your people's time, health, and on-time delivery.",
    success: "Meeting hours fall noticeably, and delivery improves.",
    constraints: "Many meetings belong to other groups, and headcount is fixed.",
    options: [
      [E, "Audit every recurring meeting this week and cancel or shorten the weakest ones."],
      [R, "Ask each person which meetings drain them and which actually help."],
      [S, "Look at which meetings link to delayed work to find the real cost."],
      [I, "Ask the other groups' leads to cut their recurring meetings, starting next month."],
    ],
  },
  {
    slug: "cross-group-opportunity",
    title: "A chance to lead something bigger",
    category: "renewal-and-growth",
    pressures: ["opportunity", "ambiguity"],
    happening:
      "A senior leader asks whether your group would take over a new company-wide initiative with no defined scope yet. It would bring visibility and possibly more headcount next year. It would also add work now, and your people are already busy. Another group has expressed interest. The leader wants your answer in a week, and offered few details. What would you do?",
    involved: "The senior leader, your people, and the other interested group.",
    stakes: "Your group's growth, visibility, and current workload.",
    success: "You make a clear-eyed choice and your people back it.",
    constraints: "Little detail, a busy group, and a one-week deadline.",
    options: [
      [S, "Ask the leader pointed questions to understand the likely size and direction."],
      [R, "Talk with your people about whether they want it and what it would mean."],
      [I, "Say yes quickly and shape the scope yourself before the other group does."],
      [E, "Estimate the hours it would take and what current work would have to move."],
    ],
  },
  {
    slug: "error-after-report",
    title: "You find an error after the report went out",
    category: "ethics-and-trust",
    pressures: ["ethics", "failure"],
    happening:
      "Two days ago, your group sent a cost analysis to leadership that recommended closing a regional office. Today a colleague notices a formula error that overstated savings by about 25 percent. Leadership is meeting Friday to make the decision. Correcting it now will be embarrassing, and the recommendation might still stand. Your manager is out until Thursday. What would you do?",
    involved: "Your colleague, your manager, and leadership.",
    stakes: "A major decision, people's jobs at the office, and your credibility.",
    success: "Leadership decides Friday with correct numbers.",
    constraints: "Your manager is out, and the decision is soon.",
    options: [
      [E, "Fix the formula, rerun the numbers, and document every change made."],
      [I, "Tell leadership today that the numbers were wrong and send the correction."],
      [R, "Thank the colleague who caught it and agree together how to handle it."],
      [S, "Check whether the corrected numbers change the recommendation before you send anything."],
    ],
  },
];

export const STARTER_ROOMS: Room[] = [
  ...EXAMPLE_ROOMS,
  ...pack("customer-success", CUSTOMER_SUCCESS),
  ...pack("sales", SALES),
  ...pack("engineering", ENGINEERING),
  ...pack("operations", OPERATIONS),
  ...pack("program", PROGRAM),
  ...pack("people", PEOPLE),
  ...pack("general", GENERAL),
];
