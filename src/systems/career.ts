// Careers: full-time jobs (ladders, listings, interviews, raises, promotions, firing, pensions),
// part-time jobs, freelance gigs, and the special-career track registry (plus military, astronaut and
// street hustle tracks). Owned by the Careers builder (see CLAUDE.md).
import { addMoney, addStat, clamp, count, counter, createPerson, fmtMoney, log } from "@/engine/core";
import { result } from "@/engine/effects";
import { queueEvent } from "@/engine/events";
import { registerActions, registerEvents, registerYearly } from "@/engine/registry";
import { chance, int, pick, shuffle } from "@/engine/rng";
import type { Career, Ctx, EventDef, GameState, Player } from "@/engine/types";
import { COUNTRIES, countryById } from "@/engine/world";
import {
  addStress,
  dismissNpcs,
  hasAssociate,
  hasBachelor,
  hasDegree,
  hasFelony,
  hasMajor,
  hasStemDegree,
  inK12,
  isFugitive,
  isStudent,
  scaled,
  yearRng,
  an,
} from "./education";

// ---------------------------------------------------------------------------
// Job data
// ---------------------------------------------------------------------------

export interface Rung {
  title: string;
  /** yearly pay range in thousands of USD before country scaling */
  pay: [number, number];
}

export interface JobReq {
  minAge?: number;
  /** high school diploma or GED */
  hs?: boolean;
  /** any of these degree codes ("MD", "JD", "BA", "BS", "PhD", "MBA"...) */
  degrees?: string[];
  /** any bachelor's in one of these majors */
  majors?: string[];
  /** any associate degree in one of these community-college programs */
  cc?: string[];
  smarts?: number;
  looks?: number;
  athleticism?: number;
  health?: number;
  charisma?: number;
  noFelony?: boolean;
  license?: boolean;
  pilot?: boolean;
}

export type Field =
  | "retail"
  | "food"
  | "service"
  | "trades"
  | "transport"
  | "public"
  | "health"
  | "tech"
  | "finance"
  | "law"
  | "edu"
  | "media"
  | "arts"
  | "science"
  | "corporate"
  | "outdoors";

export interface JobDef {
  id: string;
  field: Field;
  emoji: string;
  ladder: Rung[];
  req: JobReq;
  /** 0-3, how much the job grinds you down */
  stress?: number;
  /** builds a little fame at higher levels */
  fame?: boolean;
}

const r = (title: string, lo: number, hi: number): Rung => ({ title, pay: [lo, hi] });

export const JOBS: JobDef[] = [
  // ---- entry level ----
  { id: "cashier", field: "retail", emoji: "🧾", req: {}, stress: 1, ladder: [r("Cashier", 21, 26), r("Head Cashier", 26, 32), r("Shift Supervisor", 32, 40), r("Store Manager", 45, 65)] },
  { id: "warehouse", field: "retail", emoji: "📦", req: { health: 30 }, stress: 1, ladder: [r("Warehouse Associate", 24, 30), r("Forklift Operator", 30, 38), r("Floor Lead", 38, 46), r("Warehouse Manager", 50, 70)] },
  { id: "sales", field: "retail", emoji: "🛍️", req: { hs: true }, stress: 1, ladder: [r("Sales Associate", 22, 28), r("Department Lead", 30, 38), r("Store Manager", 45, 65), r("Regional Manager", 70, 110)] },
  { id: "linecook", field: "food", emoji: "🍳", req: {}, stress: 2, ladder: [r("Dishwasher", 19, 23), r("Line Cook", 24, 32), r("Kitchen Lead", 32, 40), r("Kitchen Manager", 42, 58)] },
  { id: "server", field: "food", emoji: "🍽️", req: { looks: 20 }, stress: 2, ladder: [r("Busser", 18, 22), r("Server", 22, 34), r("Head Server", 30, 40), r("Restaurant Manager", 45, 70)] },
  { id: "janitor", field: "service", emoji: "🧹", req: {}, stress: 0, ladder: [r("Custodian", 22, 28), r("Senior Custodian", 28, 34), r("Facilities Supervisor", 36, 52)] },
  { id: "security", field: "service", emoji: "🛡️", req: { noFelony: true, athleticism: 25 }, stress: 1, ladder: [r("Security Guard", 25, 32), r("Security Supervisor", 34, 44), r("Head of Security", 50, 80)] },
  { id: "callcenter", field: "service", emoji: "🎧", req: { hs: true }, stress: 2, ladder: [r("Call Center Agent", 24, 30), r("Team Lead", 32, 42), r("Call Center Manager", 48, 70)] },
  { id: "receptionist", field: "service", emoji: "📞", req: { hs: true, looks: 25 }, stress: 1, ladder: [r("Receptionist", 26, 32), r("Office Coordinator", 33, 42), r("Office Manager", 45, 65)] },
  { id: "stylist", field: "service", emoji: "✂️", req: { looks: 35 }, stress: 1, ladder: [r("Shampoo Assistant", 20, 25), r("Hair Stylist", 26, 40), r("Senior Stylist", 40, 55), r("Salon Manager", 55, 75)] },
  { id: "tattoo", field: "arts", emoji: "🖋️", req: {}, stress: 1, ladder: [r("Tattoo Apprentice", 15, 22), r("Tattoo Artist", 30, 55), r("Tattoo Shop Owner", 60, 110)] },
  { id: "mascot", field: "service", emoji: "🦁", req: { athleticism: 40 }, stress: 1, ladder: [r("Mascot Understudy", 20, 24), r("Team Mascot", 28, 40), r("Head Mascot", 42, 60)] },
  { id: "dealer", field: "service", emoji: "🃏", req: { minAge: 21, noFelony: true }, stress: 1, ladder: [r("Card Dealer", 24, 34), r("Pit Boss", 40, 55), r("Casino Manager", 65, 110)] },
  { id: "farmhand", field: "outdoors", emoji: "🚜", req: { health: 40 }, stress: 1, ladder: [r("Farmhand", 20, 26), r("Farm Supervisor", 30, 40), r("Farm Manager", 45, 70)] },
  { id: "landscaper", field: "outdoors", emoji: "🌳", req: {}, stress: 0, ladder: [r("Groundskeeper", 22, 28), r("Landscaper", 28, 38), r("Landscape Designer", 40, 65)] },
  { id: "comic", field: "arts", emoji: "🎤", req: { charisma: 45 }, stress: 2, fame: true, ladder: [r("Open Mic Comic", 8, 14), r("Club Comic", 22, 40), r("Touring Comedian", 60, 150), r("Comedy Headliner", 200, 600)] },
  { id: "novelist", field: "arts", emoji: "✍️", req: { smarts: 50 }, stress: 1, fame: true, ladder: [r("Aspiring Novelist", 8, 18), r("Published Author", 30, 60), r("Bestselling Author", 120, 400)] },
  // ---- trades & transport ----
  { id: "construction", field: "trades", emoji: "🏗️", req: { health: 40, athleticism: 30 }, stress: 2, ladder: [r("Construction Laborer", 28, 36), r("Carpenter", 38, 52), r("Foreman", 55, 75), r("Site Manager", 75, 110)] },
  { id: "mechanic", field: "trades", emoji: "🔧", req: { hs: true }, stress: 1, ladder: [r("Lube Technician", 25, 30), r("Auto Mechanic", 36, 50), r("Master Mechanic", 55, 75), r("Garage Owner", 70, 120)] },
  { id: "electrician", field: "trades", emoji: "⚡", req: { cc: ["Electrical Technology"] }, stress: 1, ladder: [r("Apprentice Electrician", 30, 38), r("Journeyman Electrician", 48, 65), r("Master Electrician", 70, 105)] },
  { id: "plumber", field: "trades", emoji: "🚽", req: { cc: ["Plumbing & Pipefitting"] }, stress: 1, ladder: [r("Apprentice Plumber", 30, 38), r("Plumber", 45, 62), r("Master Plumber", 65, 100)] },
  { id: "delivery", field: "transport", emoji: "🚚", req: { license: true }, stress: 1, ladder: [r("Delivery Driver", 28, 36), r("Senior Driver", 36, 44), r("Route Supervisor", 46, 60)] },
  { id: "trucker", field: "transport", emoji: "🚛", req: { license: true, hs: true, minAge: 21 }, stress: 2, ladder: [r("Long-Haul Trucker", 42, 55), r("Senior Trucker", 55, 70), r("Fleet Manager", 70, 95)] },
  { id: "busdriver", field: "transport", emoji: "🚌", req: { license: true, noFelony: true, minAge: 21 }, stress: 2, ladder: [r("Bus Driver", 34, 42), r("Senior Bus Driver", 42, 52), r("Transit Supervisor", 55, 75)] },
  { id: "mailcarrier", field: "transport", emoji: "📬", req: { license: true, noFelony: true, hs: true }, stress: 1, ladder: [r("Mail Carrier", 36, 44), r("Senior Carrier", 44, 55), r("Postmaster", 60, 85)] },
  { id: "flightattendant", field: "transport", emoji: "🧳", req: { hs: true, looks: 40, minAge: 19 }, stress: 2, ladder: [r("Flight Attendant", 32, 42), r("Senior Flight Attendant", 44, 56), r("Purser", 58, 75)] },
  { id: "pilot", field: "transport", emoji: "🛩️", req: { pilot: true, degrees: ["BA", "BS"] }, stress: 2, ladder: [r("First Officer", 80, 110), r("Airline Captain", 140, 210), r("Senior Captain", 220, 320)] },
  { id: "atc", field: "transport", emoji: "🗼", req: { smarts: 65, degrees: ["BA", "BS", "AS"] }, stress: 3, ladder: [r("Controller Trainee", 50, 60), r("Air Traffic Controller", 90, 140), r("Tower Supervisor", 150, 190)] },
  // ---- public service ----
  { id: "police", field: "public", emoji: "👮", req: { hs: true, noFelony: true, athleticism: 35, license: true }, stress: 3, ladder: [r("Police Recruit", 38, 45), r("Patrol Officer", 48, 62), r("Detective", 65, 85), r("Police Sergeant", 80, 100), r("Police Lieutenant", 95, 120), r("Police Chief", 130, 190)] },
  { id: "firefighter", field: "public", emoji: "🚒", req: { hs: true, noFelony: true, athleticism: 50, health: 50 }, stress: 3, ladder: [r("Probationary Firefighter", 36, 44), r("Firefighter", 46, 62), r("Fire Lieutenant", 64, 80), r("Fire Captain", 80, 98), r("Fire Chief", 110, 160)] },
  { id: "corrections", field: "public", emoji: "🔐", req: { hs: true, noFelony: true }, stress: 3, ladder: [r("Corrections Officer", 36, 44), r("Corrections Sergeant", 48, 60), r("Deputy Warden", 65, 85), r("Warden", 90, 130)] },
  { id: "diplomat", field: "public", emoji: "🕊️", req: { majors: ["Political Science", "History", "World Languages", "Economics"], noFelony: true, smarts: 60 }, stress: 2, ladder: [r("Attaché", 55, 68), r("Consul", 80, 110), r("Ambassador", 140, 220)] },
  { id: "socialworker", field: "public", emoji: "🫶", req: { majors: ["Psychology", "Education", "Political Science"] }, stress: 3, ladder: [r("Caseworker", 38, 46), r("Social Worker", 48, 60), r("Program Director", 65, 90)] },
  // ---- health ----
  { id: "emt", field: "health", emoji: "🚑", req: { cc: ["Emergency Medical Services"], noFelony: true }, stress: 3, ladder: [r("EMT", 30, 38), r("Paramedic", 42, 56), r("EMS Supervisor", 60, 80)] },
  { id: "hygienist", field: "health", emoji: "🪥", req: { cc: ["Dental Hygiene"] }, stress: 1, ladder: [r("Dental Hygienist", 62, 75), r("Senior Hygienist", 76, 90), r("Hygiene Coordinator", 90, 105)] },
  { id: "radtech", field: "health", emoji: "🩻", req: { cc: ["Radiologic Technology"] }, stress: 1, ladder: [r("Radiology Tech", 50, 62), r("Senior Radiology Tech", 62, 76), r("Imaging Supervisor", 78, 95)] },
  { id: "nurse", field: "health", emoji: "🩺", req: { majors: ["Nursing"], degrees: ["MSN"] }, stress: 3, ladder: [r("Staff Nurse", 62, 75), r("Charge Nurse", 76, 90), r("Nurse Manager", 92, 115), r("Nurse Practitioner", 115, 140)] },
  { id: "doctor", field: "health", emoji: "🥼", req: { degrees: ["MD"], smarts: 65 }, stress: 3, ladder: [r("Medical Resident", 58, 68), r("Attending Physician", 190, 250), r("Specialist", 260, 350), r("Chief of Medicine", 380, 500)] },
  { id: "surgeon", field: "health", emoji: "🫀", req: { degrees: ["MD"], smarts: 85 }, stress: 3, ladder: [r("Surgical Resident", 60, 70), r("Surgeon", 300, 400), r("Senior Surgeon", 420, 520), r("Chief of Surgery", 550, 750)] },
  { id: "dentist", field: "health", emoji: "🦷", req: { degrees: ["DDS"] }, stress: 2, ladder: [r("Associate Dentist", 120, 150), r("Dentist", 160, 200), r("Dental Practice Owner", 210, 320)] },
  { id: "pharmacist", field: "health", emoji: "💊", req: { degrees: ["PharmD"] }, stress: 2, ladder: [r("Staff Pharmacist", 110, 125), r("Pharmacy Manager", 128, 145), r("Director of Pharmacy", 150, 185)] },
  { id: "vet", field: "health", emoji: "🐶", req: { degrees: ["DVM"] }, stress: 2, ladder: [r("Associate Veterinarian", 85, 100), r("Veterinarian", 100, 125), r("Animal Clinic Director", 130, 170)] },
  { id: "therapist", field: "health", emoji: "🛋️", req: { majors: ["Psychology"] }, stress: 2, ladder: [r("Counselor", 42, 52), r("Therapist", 55, 75), r("Clinical Director", 85, 115)] },
  { id: "trainer", field: "health", emoji: "🏋️", req: { athleticism: 55 }, stress: 1, ladder: [r("Gym Trainer", 26, 34), r("Senior Trainer", 36, 48), r("Fitness Director", 52, 75)] },
  { id: "funeral", field: "service", emoji: "⚰️", req: { cc: ["Mortuary Science"] }, stress: 1, ladder: [r("Funeral Attendant", 30, 36), r("Funeral Director", 52, 70), r("Funeral Home Owner", 75, 120)] },
  { id: "chef", field: "food", emoji: "👨‍🍳", req: { cc: ["Culinary Arts"] }, stress: 3, fame: true, ladder: [r("Commis Chef", 28, 34), r("Sous Chef", 38, 50), r("Head Chef", 55, 80), r("Executive Chef", 85, 150)] },
  // ---- tech ----
  { id: "swe", field: "tech", emoji: "💻", req: { majors: ["Computer Science", "Mathematics", "Physics", "Mechanical Engineering"], smarts: 55 }, stress: 2, ladder: [r("Junior Developer", 72, 90), r("Software Engineer", 100, 135), r("Senior Engineer", 140, 185), r("Staff Engineer", 190, 250), r("Principal Engineer", 260, 340), r("Chief Technology Officer", 350, 600)] },
  { id: "webdev", field: "tech", emoji: "🌐", req: { cc: ["Web Development"], majors: ["Computer Science"] }, stress: 2, ladder: [r("Junior Web Developer", 48, 58), r("Web Developer", 60, 80), r("Senior Web Developer", 85, 115)] },
  { id: "data", field: "tech", emoji: "📊", req: { majors: ["Mathematics", "Computer Science", "Physics", "Economics", "Finance"], smarts: 60 }, stress: 2, ladder: [r("Data Analyst", 65, 80), r("Data Scientist", 95, 130), r("Senior Data Scientist", 135, 170), r("Head of Data", 175, 240)] },
  { id: "itsupport", field: "tech", emoji: "🖥️", req: { hs: true, smarts: 40 }, stress: 2, ladder: [r("Help Desk Tech", 34, 42), r("IT Specialist", 45, 60), r("Systems Administrator", 62, 85), r("IT Director", 95, 140)] },
  { id: "gamedev", field: "tech", emoji: "🎮", req: { majors: ["Computer Science", "Fine Arts", "Film Studies"] }, stress: 2, ladder: [r("QA Tester", 32, 40), r("Junior Game Designer", 50, 62), r("Game Designer", 65, 90), r("Lead Designer", 95, 130), r("Game Director", 140, 200)] },
  // ---- finance ----
  { id: "accountant", field: "finance", emoji: "🧮", req: { majors: ["Finance", "Economics", "Mathematics"] }, stress: 2, ladder: [r("Junior Accountant", 52, 62), r("Accountant", 64, 80), r("Senior Accountant", 82, 100), r("Controller", 110, 150), r("Chief Financial Officer", 180, 320)] },
  { id: "banker", field: "finance", emoji: "🏦", req: { majors: ["Finance", "Economics", "Mathematics"], smarts: 65 }, stress: 3, ladder: [r("Investment Analyst", 85, 110), r("Investment Associate", 130, 180), r("Vice President of Deals", 200, 280), r("Managing Director", 320, 600)] },
  { id: "teller", field: "finance", emoji: "💵", req: { hs: true, noFelony: true }, stress: 1, ladder: [r("Bank Teller", 26, 32), r("Head Teller", 33, 40), r("Branch Manager", 55, 80)] },
  { id: "trader", field: "finance", emoji: "📉", req: { majors: ["Finance", "Mathematics", "Economics", "Physics"], smarts: 70 }, stress: 3, ladder: [r("Junior Trader", 70, 95), r("Trader", 110, 180), r("Senior Trader", 190, 300), r("Head of Trading", 320, 700)] },
  { id: "insurance", field: "finance", emoji: "📋", req: { degrees: ["BA", "BS"] }, stress: 1, ladder: [r("Claims Adjuster", 45, 55), r("Senior Adjuster", 56, 70), r("Claims Manager", 72, 95)] },
  { id: "realtor", field: "finance", emoji: "🏡", req: { hs: true, charisma: 40 }, stress: 2, ladder: [r("Real Estate Agent", 30, 55), r("Senior Agent", 55, 90), r("Real Estate Broker", 90, 160)] },
  // ---- law ----
  { id: "lawyer", field: "law", emoji: "⚖️", req: { degrees: ["JD"] }, stress: 3, ladder: [r("Junior Associate", 85, 110), r("Associate", 120, 160), r("Senior Associate", 165, 210), r("Law Partner", 250, 400), r("Managing Partner", 450, 800)] },
  { id: "paralegal", field: "law", emoji: "📑", req: { cc: ["Paralegal Studies"], degrees: ["BA", "BS"] }, stress: 2, ladder: [r("Paralegal", 42, 50), r("Senior Paralegal", 52, 64), r("Legal Office Manager", 66, 85)] },
  { id: "judge", field: "law", emoji: "🧑‍⚖️", req: { degrees: ["JD"], minAge: 35, smarts: 70, noFelony: true }, stress: 2, ladder: [r("Magistrate", 120, 140), r("District Judge", 150, 180), r("Appeals Judge", 185, 215), r("High Court Justice", 230, 290)] },
  { id: "prosecutor", field: "law", emoji: "🗂️", req: { degrees: ["JD"], noFelony: true }, stress: 3, ladder: [r("Assistant Prosecutor", 65, 80), r("Senior Prosecutor", 85, 110), r("District Attorney", 120, 170)] },
  // ---- education ----
  { id: "teacher", field: "edu", emoji: "🍎", req: { majors: ["Education", "English Literature", "History", "Mathematics", "Biology", "Chemistry", "Physics", "World Languages", "Music", "Fine Arts"], noFelony: true }, stress: 2, ladder: [r("Student Teacher", 30, 36), r("Teacher", 42, 58), r("Department Head", 60, 72), r("Vice Principal", 75, 95), r("Principal", 98, 130)] },
  { id: "preschool", field: "edu", emoji: "🧸", req: { cc: ["Early Childhood Education"], majors: ["Education", "Psychology"], noFelony: true }, stress: 2, ladder: [r("Teacher's Aide", 24, 30), r("Preschool Teacher", 32, 40), r("Daycare Director", 45, 62)] },
  { id: "professor", field: "edu", emoji: "🎓", req: { degrees: ["PhD"] }, stress: 1, ladder: [r("Adjunct Lecturer", 40, 52), r("Assistant Professor", 75, 95), r("Associate Professor", 95, 120), r("Full Professor", 125, 170), r("Dean", 180, 260)] },
  { id: "librarian", field: "edu", emoji: "📚", req: { degrees: ["BA", "BS"] }, stress: 0, ladder: [r("Library Assistant", 30, 36), r("Librarian", 48, 62), r("Head Librarian", 65, 85)] },
  // ---- media & arts ----
  { id: "journalist", field: "media", emoji: "📰", req: { majors: ["Journalism", "English Literature", "Communications", "History", "Political Science"] }, stress: 2, fame: true, ladder: [r("Staff Writer", 38, 46), r("Reporter", 48, 62), r("Senior Correspondent", 65, 90), r("Editor-in-Chief", 100, 170)] },
  { id: "anchor", field: "media", emoji: "📺", req: { majors: ["Journalism", "Communications"], looks: 55 }, stress: 2, fame: true, ladder: [r("Field Reporter", 45, 58), r("Weekend Anchor", 65, 95), r("Evening News Anchor", 120, 300)] },
  { id: "meteorologist", field: "media", emoji: "🌦️", req: { majors: ["Physics", "Environmental Science", "Mathematics"] }, stress: 1, fame: true, ladder: [r("Weather Intern", 30, 36), r("Meteorologist", 55, 75), r("Chief Meteorologist", 85, 140)] },
  { id: "translator", field: "media", emoji: "🗣️", req: { majors: ["World Languages", "English Literature"] }, stress: 1, ladder: [r("Translator", 45, 58), r("Senior Translator", 60, 78), r("Lead Interpreter", 80, 110)] },
  { id: "designer", field: "arts", emoji: "🎨", req: { cc: ["Graphic Design"], majors: ["Fine Arts", "Architecture", "Film Studies"] }, stress: 1, ladder: [r("Junior Designer", 40, 48), r("Graphic Designer", 50, 65), r("Art Director", 75, 110), r("Creative Director", 120, 180)] },
  { id: "architect", field: "arts", emoji: "📐", req: { majors: ["Architecture"] }, stress: 2, ladder: [r("Junior Architect", 55, 65), r("Architect", 70, 95), r("Senior Architect", 100, 135), r("Principal Architect", 145, 220)] },
  { id: "curator", field: "arts", emoji: "🖼️", req: { majors: ["History", "Fine Arts", "Film Studies"] }, stress: 0, ladder: [r("Gallery Assistant", 32, 38), r("Assistant Curator", 45, 58), r("Curator", 62, 85), r("Museum Director", 110, 180)] },
  // ---- corporate ----
  { id: "marketing", field: "corporate", emoji: "📣", req: { majors: ["Marketing", "Communications", "Economics", "Journalism", "Film Studies", "Meme Studies"] }, stress: 2, ladder: [r("Marketing Coordinator", 45, 55), r("Marketing Manager", 65, 90), r("Marketing Director", 100, 150), r("Chief Marketing Officer", 180, 320)] },
  { id: "hr", field: "corporate", emoji: "🤝", req: { degrees: ["BA", "BS"] }, stress: 2, ladder: [r("HR Assistant", 38, 45), r("HR Generalist", 50, 62), r("HR Manager", 70, 95), r("Chief People Officer", 140, 240)] },
  { id: "consultant", field: "corporate", emoji: "🗂️", req: { degrees: ["BA", "BS"], smarts: 70 }, stress: 3, ladder: [r("Business Analyst", 75, 90), r("Consultant", 100, 130), r("Engagement Manager", 140, 190), r("Consulting Partner", 250, 450)] },
  { id: "exec", field: "corporate", emoji: "🏢", req: { degrees: ["MBA"], smarts: 55 }, stress: 3, ladder: [r("Management Trainee", 70, 85), r("Manager", 95, 125), r("Director", 140, 190), r("Vice President", 220, 320), r("Chief Operating Officer", 380, 700), r("CEO", 800, 3000)] },
  // ---- science & outdoors ----
  { id: "engineer", field: "science", emoji: "⚙️", req: { majors: ["Mechanical Engineering", "Aerospace Engineering", "Physics"] }, stress: 2, ladder: [r("Junior Engineer", 65, 78), r("Mechanical Engineer", 80, 100), r("Senior Engineer", 105, 135), r("Chief Engineer", 145, 200)] },
  { id: "aeroeng", field: "science", emoji: "🛰️", req: { majors: ["Aerospace Engineering"], smarts: 70 }, stress: 2, ladder: [r("Junior Aerospace Engineer", 75, 90), r("Aerospace Engineer", 95, 125), r("Lead Propulsion Engineer", 130, 175), r("Chief Rocket Scientist", 190, 260)] },
  { id: "lab", field: "science", emoji: "🔬", req: { majors: ["Biology", "Chemistry", "Physics", "Environmental Science"] }, stress: 1, ladder: [r("Lab Technician", 38, 46), r("Research Associate", 50, 62), r("Scientist", 75, 100), r("Senior Scientist", 105, 140), r("Research Director", 150, 220)] },
  { id: "zookeeper", field: "outdoors", emoji: "🦒", req: { majors: ["Biology", "Environmental Science"] }, stress: 1, ladder: [r("Zookeeper", 32, 40), r("Senior Zookeeper", 42, 52), r("Zoo Curator", 60, 85)] },
  { id: "ranger", field: "outdoors", emoji: "🌲", req: { majors: ["Environmental Science", "Biology", "History"], noFelony: true }, stress: 0, ladder: [r("Park Ranger", 38, 46), r("Senior Ranger", 48, 60), r("Chief Ranger", 65, 90)] },
];

export const jobById = (id: unknown) => JOBS.find((j) => j.id === id);

export interface PartTimeDef {
  id: string;
  title: string;
  emoji: string;
  /** hourly wage in USD before scaling */
  wage: number;
  hours: [number, number];
  minAge: number;
  license?: boolean;
  athleticism?: number;
  smarts?: number;
  charisma?: number;
}
export const PART_TIME: PartTimeDef[] = [
  { id: "pt-usher", title: "Movie Theater Usher", emoji: "🎟️", wage: 9, hours: [12, 20], minAge: 14 },
  { id: "pt-bagger", title: "Grocery Bagger", emoji: "🛒", wage: 8.5, hours: [10, 20], minAge: 14 },
  { id: "pt-carwash", title: "Car Wash Attendant", emoji: "🧽", wage: 9, hours: [10, 20], minAge: 14 },
  { id: "pt-library", title: "Library Page", emoji: "📚", wage: 9, hours: [8, 15], minAge: 14 },
  { id: "pt-fastfood", title: "Burger Joint Crew", emoji: "🍔", wage: 9.5, hours: [12, 25], minAge: 14 },
  { id: "pt-caddie", title: "Golf Caddie", emoji: "⛳", wage: 10, hours: [10, 20], minAge: 14 },
  { id: "pt-dish", title: "Dishwasher", emoji: "🧼", wage: 9, hours: [15, 28], minAge: 14 },
  { id: "pt-bowling", title: "Bowling Alley Attendant", emoji: "🎳", wage: 9, hours: [10, 20], minAge: 15 },
  { id: "pt-petstore", title: "Pet Store Clerk", emoji: "🐠", wage: 9.5, hours: [10, 20], minAge: 15 },
  { id: "pt-lifeguard", title: "Lifeguard", emoji: "🛟", wage: 12, hours: [12, 25], minAge: 15, athleticism: 45 },
  { id: "pt-barista", title: "Coffee Shop Barista", emoji: "☕", wage: 10, hours: [12, 25], minAge: 16 },
  { id: "pt-camp", title: "Camp Counselor", emoji: "🏕️", wage: 10, hours: [20, 30], minAge: 16 },
  { id: "pt-pizza", title: "Pizza Delivery Driver", emoji: "🍕", wage: 11, hours: [15, 25], minAge: 16, license: true },
  { id: "pt-tutor", title: "Tutoring Center Tutor", emoji: "✏️", wage: 14, hours: [6, 12], minAge: 16, smarts: 65 },
  { id: "pt-kiosk", title: "Mall Kiosk Seller", emoji: "🕶️", wage: 10, hours: [12, 24], minAge: 16, charisma: 35 },
  { id: "pt-valet", title: "Valet", emoji: "🔑", wage: 11, hours: [12, 24], minAge: 18, license: true },
  { id: "pt-mover", title: "Furniture Mover", emoji: "🛋️", wage: 13, hours: [12, 25], minAge: 18, athleticism: 40 },
];
export const partTimeById = (id: unknown) => PART_TIME.find((j) => j.id === id);

export interface GigDef {
  id: string;
  label: string;
  emoji: string;
  /** fair hourly rate in USD before scaling */
  rate: number;
  hours: [number, number];
  minAge: number;
  smarts?: number;
  charisma?: number;
}
export const GIGS: GigDef[] = [
  { id: "gig-dog", label: "Walk the neighbors' dogs", emoji: "🐕", rate: 10, hours: [4, 12], minAge: 13 },
  { id: "gig-babysit", label: "Babysit", emoji: "🍼", rate: 11, hours: [4, 12], minAge: 13 },
  { id: "gig-lawn", label: "Mow lawns", emoji: "🌱", rate: 12, hours: [3, 10], minAge: 13 },
  { id: "gig-petsit", label: "Pet-sit", emoji: "🐈", rate: 9, hours: [5, 15], minAge: 13 },
  { id: "gig-carwash", label: "Wash cars", emoji: "🚗", rate: 10, hours: [3, 8], minAge: 13 },
  { id: "gig-snow", label: "Shovel snow", emoji: "❄️", rate: 14, hours: [2, 8], minAge: 13 },
  { id: "gig-tutor", label: "Tutor a kid", emoji: "✏️", rate: 15, hours: [3, 10], minAge: 14, smarts: 60 },
  { id: "gig-handy", label: "Handyman job", emoji: "🔨", rate: 18, hours: [4, 12], minAge: 16 },
  { id: "gig-furniture", label: "Assemble flat-pack furniture", emoji: "🪛", rate: 16, hours: [2, 8], minAge: 16 },
  { id: "gig-party", label: "Kids' party entertainer", emoji: "🤡", rate: 25, hours: [2, 5], minAge: 16, charisma: 40 },
];
export const gigById = (id: unknown) => GIGS.find((g) => g.id === id);

// ---------------------------------------------------------------------------
// Basic helpers
// ---------------------------------------------------------------------------

const PRE = ["Apex", "Bluefin", "Copperleaf", "Driftwood", "Evergreen", "Foxglove", "Granite", "Harborline", "Ironclad", "Juniper", "Keystone", "Lumen", "Meridian", "Northstar", "Oakridge", "Pinnacle", "Quillfeather", "Redwood", "Silverline", "Tidewater", "Umberfield", "Vantage", "Westbrook", "Zenith", "Brightwater", "Cobalt", "Dandelion", "Ember"];
const POST: Record<Field, string[]> = {
  retail: ["Mart", "Outfitters", "Goods Co.", "Supply"],
  food: ["Kitchen", "Bistro", "Diner", "Grill House"],
  service: ["Services", "Group", "Hospitality", "& Co."],
  trades: ["Builders", "Contracting", "Works", "Repair"],
  transport: ["Logistics", "Airways", "Transit", "Freight"],
  public: ["Department", "City Services", "Bureau", "Agency"],
  health: ["Medical Center", "Health", "General Hospital", "Clinic"],
  tech: ["Labs", "Systems", "Software", "Digital"],
  finance: ["Capital", "Partners", "Bank", "Financial"],
  law: ["& Associates", "Legal", "Law Group", "LLP"],
  edu: ["Academy", "School District", "Institute", "Learning Center"],
  media: ["Media", "Broadcasting", "Press", "News Network"],
  arts: ["Studio", "Collective", "Gallery", "Design"],
  science: ["Research", "Dynamics", "Scientific", "Aerospace"],
  corporate: ["Holdings", "Industries", "Global", "Corporation"],
  outdoors: ["Farms", "Parks Service", "Wildlife Center", "Landscaping"],
};
const PUBLIC_NAMES: Partial<Record<string, string>> = {
  police: "City Police Department",
  firefighter: "City Fire Department",
  corrections: "State Correctional Facility",
  diplomat: "Foreign Ministry",
  judge: "District Court",
  prosecutor: "District Attorney's Office",
  mailcarrier: "National Postal Service",
  busdriver: "City Transit Authority",
  socialworker: "Family Services Agency",
  ranger: "National Parks Service",
  teacher: "Public School District",
  librarian: "Public Library",
};

/** Deterministic company name for a listing (safe in render). */
export function companyFor(s: GameState, job: JobDef, salt = 0): string {
  const named = PUBLIC_NAMES[job.id];
  if (named) return `${s.player.city} ${named}`;
  let h = salt;
  for (const ch of job.id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  const g = yearRng(s, h);
  return `${pick(g, PRE)} ${pick(g, POST[job.field])}`;
}

export const hasPilotLicense = (p: Player) => !!(p.flags.astroPilot || p.flags.pilotLicense || p.flags.license_pilot || p.flags.pilot);

function eduMatch(p: Player, req: JobReq): boolean {
  const needs = req.degrees || req.majors || req.cc;
  if (!needs) return true;
  if (req.degrees?.some((d) => hasDegree(p, d))) return true;
  if (req.majors?.some((m) => hasMajor(p, m))) return true;
  if (req.cc?.some((c) => hasAssociate(p, c))) return true;
  return false;
}

/** Human-readable education requirement for a job. */
export function eduLabel(req: JobReq): string | null {
  const parts: string[] = [];
  if (req.degrees?.length) {
    const ds = req.degrees.map((d) => (d === "BA" || d === "BS" ? "bachelor's" : d === "AS" ? "associate" : d));
    parts.push(Array.from(new Set(ds)).join(" or "));
  }
  if (req.majors?.length) parts.push(`degree in ${req.majors.slice(0, 3).join("/")}${req.majors.length > 3 ? "..." : ""}`);
  if (req.cc?.length) parts.push(`${req.cc[0]} (community college)`);
  if (parts.length) return parts.join(" or ");
  if (req.hs) return "High school diploma";
  return null;
}

/** Why the player can't apply for this full-time job (false = can apply). */
export function jobReason(s: GameState, job: JobDef): string | false {
  const p = s.player;
  const q = job.req;
  if (p.prison) return "Not from a cell";
  if (p.age < (q.minAge ?? 18)) return `Age ${q.minAge ?? 18}+`;
  if (p.career?.jobId === job.id) return "Your current job";
  if (isStudent(p)) return "Finish school first";
  if (inK12(p)) return "Finish high school first";
  if (!eduMatch(p, q)) return `Needs ${eduLabel(q)}`;
  if (q.hs && !p.education.highSchoolGrad && !(q.degrees || q.majors || q.cc)) return "High school diploma or GED";
  if (q.noFelony && hasFelony(p)) return "No felony record";
  if (q.noFelony && isFugitive(p)) return "Can't pass a background check (wanted)";
  if (q.license && !p.driversLicense) return "Driver's license";
  if (q.pilot && !hasPilotLicense(p)) return "Pilot's license";
  if (q.smarts && p.stats.smarts < q.smarts) return `Smarts ${q.smarts}+`;
  if (q.looks && p.stats.looks < q.looks) return `Looks ${q.looks}+`;
  if (q.health && p.stats.health < q.health) return `Health ${q.health}+`;
  if (q.athleticism && p.hidden.athleticism < q.athleticism) return `Athleticism ${q.athleticism}+`;
  if (q.charisma && p.hidden.charisma < q.charisma) return `Charisma ${q.charisma}+`;
  return false;
}

/** Interview success chance (0..1, pure). Criminal records, recent firings and age hurt. */
export function hireChance(s: GameState, job: JobDef): number {
  const p = s.player;
  const q = job.req;
  let c = 0.55;
  c += (p.stats.smarts - (q.smarts ?? 40)) / 260;
  c += (p.hidden.charisma - 50) / 300;
  c += (p.stats.looks - 50) / (q.looks ? 220 : 700);
  if (q.athleticism) c += (p.hidden.athleticism - q.athleticism) / 300;
  if (p.flags.greek) c += 0.04;
  if (p.criminalRecord.length) c -= hasFelony(p) ? 0.3 : 0.12;
  if (isFugitive(p)) c -= 0.15;
  const firedAt = Number(p.flags.lastFiredAge);
  if (Number.isFinite(firedAt) && p.flags.lastFiredAge !== undefined && p.age - firedAt <= 2) c -= 0.1;
  if (p.age >= 60) c -= (p.age - 60) / 80;
  c -= job.ladder[0].pay[0] / 1000;
  return clamp(c, 0.03, 0.95);
}

export function partTimeReason(s: GameState, j: PartTimeDef): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < j.minAge) return `Age ${j.minAge}+`;
  if (p.career?.jobId === j.id) return "Your current job";
  if (p.career && !p.career.partTime) return "You already have a full-time job";
  if (j.license && !p.driversLicense) return "Driver's license";
  if (j.athleticism && p.hidden.athleticism < j.athleticism) return `Athleticism ${j.athleticism}+`;
  if (j.smarts && p.stats.smarts < j.smarts) return `Smarts ${j.smarts}+`;
  if (j.charisma && p.hidden.charisma < j.charisma) return `Charisma ${j.charisma}+`;
  return false;
}
export function partTimeChance(s: GameState): number {
  const p = s.player;
  let c = 0.7 + (p.hidden.charisma - 50) / 300 + (p.stats.looks - 50) / 600;
  if (hasFelony(p)) c -= 0.25;
  else if (p.criminalRecord.length) c -= 0.1;
  return clamp(c, 0.1, 0.95);
}

export function gigReason(s: GameState, g: GigDef): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.age < g.minAge) return `Age ${g.minAge}+`;
  if (g.smarts && p.stats.smarts < g.smarts) return `Smarts ${g.smarts}+`;
  if (g.charisma && p.hidden.charisma < g.charisma) return `Charisma ${g.charisma}+`;
  return false;
}
export const GIG_RATES = {
  low: { label: "Cheap", mult: 0.75, odds: 0.95 },
  fair: { label: "Fair", mult: 1, odds: 0.75 },
  high: { label: "Premium", mult: 1.6, odds: 0.35 },
} as const;
export type GigRate = keyof typeof GIG_RATES;

/** Job listings for this year (deterministic; safe in render). The recruiter shows every job I qualify for. */
export function jobListings(s: GameState): JobDef[] {
  const p = s.player;
  const qualified = JOBS.filter((j) => !jobReason(s, j));
  if (Number(p.flags.recruiterAge) === p.age && p.flags.recruiterAge !== undefined) {
    return qualified.slice().sort((a, b) => b.ladder[0].pay[0] - a.ladder[0].pay[0]);
  }
  const g = yearRng(s, 31);
  const base = shuffle(g, JOBS).slice(0, 12);
  for (const j of shuffle(g, qualified).slice(0, 4)) if (!base.includes(j)) base.push(j);
  return base.sort((a, b) => a.ladder[0].pay[0] - b.ladder[0].pay[0]);
}

/** Part-time openings this year (deterministic). */
export function partTimeListings(s: GameState): PartTimeDef[] {
  return shuffle(yearRng(s, 47), PART_TIME).slice(0, 10).sort((a, b) => a.minAge - b.minAge || a.wage - b.wage);
}

export function rollPay(s: GameState, rung: Rung): number {
  return scaled(s, int(s, rung.pay[0], rung.pay[1]) * 1000);
}

/** Pay a gross amount after country income tax, log it, return the net. */
export function payNet(s: GameState, gross: number, line: (net: number) => string, tone: "good" | "neutral" = "neutral"): number {
  if (!(gross > 0)) return 0;
  const tax = countryById(s.player.country).tax;
  const net = Math.round(gross * (1 - tax));
  addMoney(s, net);
  log(s, line(net), tone, { money: net });
  return net;
}

/** Fame-scaled star pay: a base fee plus a superstar bonus that explodes near max fame. */
export function starPay(s: GameState, baseUsd: number, topUsd: number, fame = s.player.fame.fame): number {
  const f = Math.max(0, Math.min(100, fame)) / 100;
  const mult = 0.7 + (int(s, 0, 60) / 100);
  return Math.round(baseUsd * Math.max(0.5, countryById(s.player.country).wealth) + topUsd * Math.pow(f, 3.5) * mult);
}

export const isWorking = (p: Player) => !!p.career;
export const isStandardJob = (c: Career | null | undefined): boolean => !!c && !c.track;

export function ladderOf(c: Career): Rung[] {
  const def = jobById(c.jobId);
  if (def) return def.ladder;
  return [{ title: c.title || "Employee", pay: [Math.max(1, Math.round((c.salary || 30000) / 1000)), Math.max(2, Math.round(((c.salary || 30000) * 1.3) / 1000))] }];
}

// ---------------------------------------------------------------------------
// Work NPCs
// ---------------------------------------------------------------------------

export const workNpcs = (s: GameState) => Object.values(s.people).filter((n) => n.role === "boss" || n.role === "coworker");

function spawnWorkNpcs(s: GameState, bossTitle: string, myTitle: string, coworkers: number) {
  dismissNpcs(s, workNpcs(s));
  const p = s.player;
  const boss = createPerson(s, { role: "boss", age: int(s, Math.max(25, p.age), Math.max(30, p.age + 25)), relationship: int(s, 35, 65), jobTitle: bossTitle, meta: { strict: int(s, 0, 100) } });
  boss.salary = scaled(s, int(s, 60, 160) * 1000);
  for (let i = 0; i < coworkers; i++) {
    createPerson(s, { role: "coworker", age: Math.max(16, p.age + int(s, -8, 12)), relationship: int(s, 30, 65), jobTitle: myTitle });
  }
}

// ---------------------------------------------------------------------------
// Special-career track registry
// ---------------------------------------------------------------------------

export type EndReason = "quit" | "fired" | "prison" | "retired" | "replaced";

export interface TrackDef {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  /** requirement hint shown on the special-careers grid */
  hint: string | ((s: GameState) => string);
  /** why the start action can't run (false = can start) */
  startReason: (s: GameState) => string | false;
  /** success odds of the start action (0..1), shown as % */
  startOdds?: (s: GameState) => number;
  /** action that starts (or advances toward) this track */
  startAction: string;
  /** label for the start button */
  startLabel?: string | ((s: GameState) => string);
  /** yearly logic while p.career.track === id (salary, counters, progression) */
  yearly: (s: GameState) => void;
  onEnd?: (s: GameState, why: EndReason) => void;
  /** action group rendered on the My Job tab */
  group: string;
  bars?: (s: GameState) => { label: string; value: number; emoji?: string }[];
  info?: (s: GameState) => string[];
  /** hide the grid row's start button while this is true (e.g. royalty) */
  order?: number;
}
export const TRACKS: Record<string, TrackDef> = {};
export function registerTrack(t: TrackDef) {
  if (TRACKS[t.id]) throw new Error(`Duplicate track: ${t.id}`);
  TRACKS[t.id] = t;
}

/** Non-track rows on the special careers grid (royalty, links to other systems). */
export interface SpecialLink {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  hint: string | ((s: GameState) => string);
  active: (s: GameState) => boolean;
  reason: (s: GameState) => string | false;
  order?: number;
}
export const SPECIAL_LINKS: SpecialLink[] = [];
export function registerSpecialLink(l: SpecialLink) {
  SPECIAL_LINKS.push(l);
}

export const trackOf = (p: Player): TrackDef | undefined => (p.career?.track ? TRACKS[p.career.track] : undefined);

/** Common "you need to be free to start this" check for special careers. */
export function freeForTrack(s: GameState, trackId?: string): string | false {
  const p = s.player;
  if (p.prison) return "Not from a cell";
  if (p.career?.track && p.career.track === trackId) return "Already doing this";
  if (p.career && !p.career.partTime) return "Quit your current job first";
  if (isStudent(p)) return "Finish (or quit) school first";
  return false;
}

/** Start a special-career track (replaces any part-time job). */
export function startTrack(s: GameState, id: string, init: { title: string; company?: string; salary?: number; level?: number; meta?: Career["meta"]; performance?: number }) {
  const p = s.player;
  if (p.career) endCareer(s, "replaced");
  p.career = {
    jobId: `track:${id}`,
    title: init.title,
    company: init.company ?? "Self-employed",
    salary: init.salary ?? 0,
    level: init.level ?? 0,
    performance: init.performance ?? 60,
    yearsInRole: 0,
    yearsTotal: 0,
    partTime: false,
    track: id,
    meta: init.meta ?? {},
  };
  p.retired = false;
}

/** End whatever job/track I have. Logs unless `silent`. */
export function endCareer(s: GameState, why: EndReason, line?: string) {
  const p = s.player;
  const c = p.career;
  if (!c) return;
  const t = c.track ? TRACKS[c.track] : undefined;
  try {
    t?.onEnd?.(s, why);
  } catch (e) {
    console.error("track onEnd failed", e);
  }
  dismissNpcs(s, workNpcs(s));
  p.career = null;
  if (line) log(s, line, why === "fired" || why === "prison" ? "bad" : "neutral");
}

// ---------------------------------------------------------------------------
// Hiring / firing / promotion (standard jobs)
// ---------------------------------------------------------------------------

export function hireJob(s: GameState, jobId: string, company?: string, silent = false): boolean {
  const p = s.player;
  const def = jobById(jobId);
  if (!def || !p.alive || p.prison) return false;
  const co = company || companyFor(s, def);
  if (p.career) endCareer(s, "replaced", `I left my job as ${an(p.career.title)}.`);
  const rung = def.ladder[0];
  p.career = {
    jobId: def.id,
    title: rung.title,
    company: co,
    salary: rollPay(s, rung),
    level: 0,
    performance: int(s, 50, 62),
    yearsInRole: 0,
    yearsTotal: 0,
    partTime: false,
    meta: {},
  };
  p.retired = false;
  spawnWorkNpcs(s, def.ladder[Math.min(def.ladder.length - 1, 2)].title, rung.title, int(s, 2, 4));
  if (!silent) log(s, `💼 I got hired as ${an(rung.title)} at ${co}!`, "major");
  return true;
}

export function hirePartTime(s: GameState, ptId: string): boolean {
  const p = s.player;
  const j = partTimeById(ptId);
  if (!j || !p.alive || p.prison) return false;
  if (p.career) endCareer(s, "replaced", `I left my job as ${an(p.career.title)}.`);
  const hours = int(s, j.hours[0], j.hours[1]);
  const hourly = Math.round(j.wage * countryById(p.country).wealth * 100) / 100;
  p.career = {
    jobId: j.id,
    title: j.title,
    company: companyFor(s, { id: j.id, field: "retail", emoji: j.emoji, ladder: [], req: {} }),
    salary: Math.round(hourly * hours * 48),
    level: 0,
    performance: int(s, 50, 65),
    yearsInRole: 0,
    yearsTotal: 0,
    partTime: true,
    meta: { hourly, hours },
  };
  p.retired = false;
  spawnWorkNpcs(s, "Shift Manager", j.title, int(s, 1, 3));
  return true;
}

export function promote(s: GameState, silent = false): boolean {
  const p = s.player;
  const c = p.career;
  if (!c || c.track) return false;
  const ladder = ladderOf(c);
  if (c.level >= ladder.length - 1) {
    if (!jobById(c.jobId) && !c.title.startsWith("Senior ")) {
      c.title = `Senior ${c.title}`;
      c.salary = Math.round(c.salary * 1.12);
      c.yearsInRole = 0;
      count(s, "promotions");
      if (!silent) log(s, `📈 I was promoted to ${c.title}!`, "major");
      return true;
    }
    return false;
  }
  c.level += 1;
  const rung = ladder[c.level];
  c.title = rung.title;
  c.salary = Math.max(Math.round(c.salary * 1.08), rollPay(s, rung));
  c.yearsInRole = 0;
  c.performance = clamp(c.performance - 10);
  count(s, "promotions");
  addStat(s, "happiness", int(s, 5, 12));
  if (!silent) log(s, `📈 I was promoted to ${rung.title}! New salary: ${fmtMoney(c.salary)}.`, "major");
  return true;
}

export function fireFromJob(s: GameState, reason = "for poor performance") {
  const p = s.player;
  const c = p.career;
  if (!c) return;
  count(s, "fired");
  p.flags.lastFiredAge = p.age;
  addStat(s, "happiness", -int(s, 8, 18));
  endCareer(s, "fired", `🔥 I got fired from my job as ${an(c.title)} ${reason}.`);
}

/** Retire from a standard job. Pension = half salary × (years / 30), if performance wasn't red. */
export function retire(s: GameState): number {
  const p = s.player;
  const c = p.career;
  if (!c) return 0;
  let pension = 0;
  if (!c.partTime && !c.track && c.yearsTotal >= 10 && c.performance >= 40) {
    pension = Math.round((c.salary * 0.5 * Math.min(1, c.yearsTotal / 30)) / 100) * 100;
    p.pension = Math.max(p.pension || 0, pension);
  }
  const title = c.title;
  endCareer(s, "retired");
  p.retired = true;
  addStress(s, -25);
  log(s, pension > 0 ? `🏖️ I retired as ${an(title)}. My pension pays ${fmtMoney(pension)} a year.` : `🏖️ I retired as ${an(title)}. No pension, but endless naps.`, "major");
  return pension;
}

// ---------------------------------------------------------------------------
// Yearly
// ---------------------------------------------------------------------------

function standardYear(s: GameState) {
  const p = s.player;
  const c = p.career!;
  const def = jobById(c.jobId);
  const pt = partTimeById(c.jobId);
  c.yearsInRole += 1;
  c.yearsTotal += 1;
  count(s, "yearsWorked");
  const effort = Number(c.meta.effort) || 0;
  const slack = Number(c.meta.slack) || 0;
  let d = int(s, -7, 3) + effort * 2 - slack * 2 + Math.round((p.hidden.discipline - 50) / 25);
  if (p.stats.happiness < 25) d -= 3;
  if (p.stats.health < 25) d -= 3;
  c.performance = clamp(c.performance + d);
  c.meta.effort = 0;
  c.meta.slack = 0;
  addStress(s, (def?.stress ?? 1) * int(s, 1, 3) + effort * 2 - 3);

  // pay
  if (c.partTime) {
    const hourly = Number(c.meta.hourly) || 0;
    const hours = Number(c.meta.hours) || 0;
    const gross = hourly > 0 && hours > 0 ? Math.round(hourly * hours * 48) : c.salary;
    c.salary = gross;
    payNet(s, gross, (net) => `I made ${fmtMoney(net)} working part-time as ${an(c.title)}.`);
  } else {
    payNet(s, c.salary, (net) => `I took home ${fmtMoney(net)} after taxes as ${an(c.title)}.`);
  }

  // firing
  if ((c.performance <= 15 && chance(s, 0.45)) || (c.performance <= 30 && chance(s, 0.15))) {
    fireFromJob(s);
    return;
  }
  // raise: 3-8% scaled by performance
  if (!c.partTime) {
    const pct = 3 + 5 * clamp((c.performance - 30) / 60, 0, 1);
    c.salary = Math.round(c.salary * (1 + pct / 100));
  } else if (c.performance >= 70 && chance(s, 0.4)) {
    c.meta.hourly = Math.round((Number(c.meta.hourly) || 0) * 1.05 * 100) / 100;
  }
  // promotion
  if (!c.partTime && c.performance >= 70 && c.yearsInRole >= 2 && chance(s, clamp(0.35 + (c.performance - 70) / 100, 0, 0.7))) {
    promote(s);
  }
  // fame-building jobs
  if (def?.fame && c.level >= 1) p.fame.fame = clamp(p.fame.fame + int(s, 0, c.level * 2));
  if (pt && p.age >= 26 && chance(s, 0.15)) log(s, `I'm ${p.age} and still ${an(c.title)}. My manager is 19.`, "neutral");
}

function careerYear(s: GameState) {
  const p = s.player;
  // pension keeps paying, even behind bars
  if (p.retired && p.pension > 0) {
    payNet(s, p.pension, (net) => `My pension paid out ${fmtMoney(net)}.`);
  }
  const c = p.career;
  if (!c) {
    // prison.ts (and others) may null the career directly; clear the leftover boss/coworkers
    if (workNpcs(s).length) dismissNpcs(s, workNpcs(s));
    return;
  }
  if (p.prison) {
    const title = c.title;
    endCareer(s, "prison", `I lost my job as ${an(title)} because I'm in prison.`);
    return;
  }
  const t = c.track ? TRACKS[c.track] : undefined;
  if (c.track && t) {
    t.yearly(s);
    return;
  }
  if (c.track && !t) {
    // unknown track (old save / removed content): treat as a plain job
    delete c.track;
  }
  if (c.jobId === "inherited") migratePlaceholderJob(s);
  standardYear(s);
}

/**
 * Old saves: heirs used to inherit a placeholder job (jobId "inherited") with no real ladder, so it topped out
 * after one "Senior" bump. Move it onto the real job whose ladder has that title ("Nurse" → "Staff Nurse").
 * Titles with no matching ladder keep the legacy placeholder behavior.
 */
function migratePlaceholderJob(s: GameState) {
  const c = s.player.career!;
  const want = c.title.replace(/^Senior /, "").toLowerCase();
  const find = (match: (t: string) => boolean) => {
    for (const def of JOBS) {
      const level = def.ladder.findIndex((r) => match(r.title.toLowerCase()));
      if (level >= 0) return { def, level };
    }
    return null;
  };
  const hit = find((t) => t === want) ?? find((t) => t.endsWith(` ${want}`));
  if (!hit) return;
  c.jobId = hit.def.id;
  c.level = hit.level;
  c.title = hit.def.ladder[hit.level].title;
}

registerYearly({ id: "career", order: 30, run: careerYear });

// ---------------------------------------------------------------------------
// Interview popup
// ---------------------------------------------------------------------------

const QUESTIONS = [
  "Where do you see yourself in five years?",
  "What's your greatest weakness?",
  "Why should we hire you over the 300 other people who applied?",
  "Tell me about a time you failed spectacularly.",
  "If you were a kitchen appliance, which one would you be, and why?",
  "How do you handle conflict with a coworker who microwaves fish?",
  "What would your last boss say about you, if they were legally allowed to?",
  "Can you walk me through this two-year gap on your résumé?",
  "Estimate how many rubber ducks would fit in this conference room.",
  "What's a skill you have that isn't on your résumé?",
];

/** Queue the interview popup for a job (applies requirements first). Returns false if blocked. */
export function applyForJob(s: GameState, jobId: string, company?: string): boolean {
  const def = jobById(jobId);
  const p = s.player;
  if (!def) return false;
  const why = jobReason(s, def);
  if (why) {
    s.notices.push({ title: "Can't apply", text: why, emoji: def.emoji, tone: "neutral" });
    return false;
  }
  const pct = Math.round(hireChance(s, def) * 100);
  return queueEvent(s, "job-interview", undefined, {
    jobId: def.id,
    job: def.ladder[0].title,
    ajob: an(def.ladder[0].title),
    company: company || companyFor(s, def),
    pct,
    q: int(s, 0, QUESTIONS.length - 1),
    age: p.age,
  });
}

const hiredWeight = (mult: (p: Player) => number) => (ctx: Ctx) => clamp(Math.round((Number(ctx.vars.pct) || 50) * mult(ctx.p)), 1, 99);
const rejectWeight = (mult: (p: Player) => number) => (ctx: Ctx) => 100 - clamp(Math.round((Number(ctx.vars.pct) || 50) * mult(ctx.p)), 1, 99);
const hireFx = [{ fn: ({ s, vars }: Ctx) => void hireJob(s, String(vars.jobId), String(vars.company), true) }, { stat: "happiness" as const, d: [6, 12] as [number, number] }];
const rejectFx = [{ stat: "happiness" as const, d: [-6, -2] as [number, number] }];

const interview: EventDef = {
  id: "job-interview",
  manual: true,
  tag: "Career",
  title: "JOB INTERVIEW",
  emoji: "🤝",
  text: (ctx) => `Interview for ${ctx.vars.job} at ${ctx.vars.company}. Odds: ${ctx.vars.pct}%. The hiring manager leaned back: "${QUESTIONS[Number(ctx.vars.q) || 0] ?? QUESTIONS[0]}"`,
  choices: [
    {
      label: "Answer confidently",
      emoji: "😎",
      outcomes: [
        { weight: hiredWeight((p) => 0.9 + p.hidden.charisma / 500), text: "I answered like I'd rehearsed it in the mirror, because I had. {company} hired me as {ajob}!", tone: "good", effects: hireFx },
        { weight: rejectWeight((p) => 0.9 + p.hidden.charisma / 500), text: "I was confident. Too confident. They said they'd 'keep my résumé on file.' The file is a shredder.", tone: "bad", effects: rejectFx },
      ],
    },
    {
      label: "Be brutally honest",
      emoji: "😬",
      outcomes: [
        { weight: hiredWeight((p) => 0.85 + p.hidden.karma / 400), text: "I told the truth, the whole truth, and a bit too much truth. They found it refreshing. I'm their new {job}!", tone: "good", effects: hireFx },
        { weight: rejectWeight((p) => 0.85 + p.hidden.karma / 400), text: "I was honest. The silence afterward was the loudest thing I've ever heard. No job.", tone: "bad", effects: rejectFx },
      ],
    },
    {
      label: "Crack a joke",
      emoji: "🤡",
      outcomes: [
        { weight: hiredWeight((p) => 0.4 + p.hidden.charisma / 120), text: "My joke killed. The interviewer snorted coffee. {company} hired me on the spot as {ajob}!", tone: "good", effects: hireFx },
        { weight: rejectWeight((p) => 0.4 + p.hidden.charisma / 120), text: "My joke died in the room and nobody held a funeral. They walked me out personally.", tone: "bad", effects: rejectFx },
      ],
    },
    {
      label: "Flatter the interviewer",
      emoji: "🥹",
      outcomes: [
        { weight: hiredWeight((p) => 0.8 + p.stats.looks / 400), text: "I complimented their office plants by name. They were moved. I'm the new {job} at {company}!", tone: "good", effects: hireFx },
        { weight: rejectWeight((p) => 0.8 + p.stats.looks / 400), text: "I complimented their haircut. It was a wig. I did not get the job.", tone: "bad", effects: rejectFx },
      ],
    },
  ],
};
registerEvents([interview]);

// ---------------------------------------------------------------------------
// Standard job actions
// ---------------------------------------------------------------------------

const noJob = (p: Player): string | false => (p.prison ? "Not from a cell" : !p.career ? "No job" : false);
const stdJob = (p: Player): string | false => noJob(p) || (p.career?.track ? "Not for this career" : false);

registerActions([
  {
    id: "job-apply",
    label: "Apply for a job",
    emoji: "📨",
    group: "jobs",
    minAge: 18,
    description: "Pick a listing, then interview",
    disabled: ({ s }) => (s.player.prison ? "Not from a cell" : jobListings(s).some((j) => !jobReason(s, j)) ? false : "Nothing you qualify for this year"),
    run: ({ s, vars }) => {
      const list = jobListings(s).filter((j) => !jobReason(s, j));
      const job = list.find((j) => j.id === vars.job) ?? (list.length ? pick(s, list) : undefined);
      if (!job) return;
      applyForJob(s, job.id, typeof vars.company === "string" ? vars.company : undefined);
    },
  },
  {
    id: "job-recruiter",
    label: "Hire a recruiter",
    emoji: "🕵️",
    group: "jobs",
    minAge: 18,
    perYear: 1,
    description: "Shows every job you qualify for this year",
    disabled: ({ s, p }) => (p.prison ? "Not from a cell" : p.money < scaled(s, 950) ? `Need ${fmtMoney(scaled(s, 950))}` : Number(p.flags.recruiterAge) === p.age && p.flags.recruiterAge !== undefined ? "Already hired this year" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.recruiterAge = p.age;
      const n = JOBS.filter((j) => !jobReason(s, j)).length;
      result(ctx, { title: "Recruiter", emoji: "🕵️", text: `I paid a recruiter named Chad to find me work. He found ${n} ${n === 1 ? "job" : "jobs"} I actually qualify for.`, effects: [{ money: -scaled(s, 950) }] });
    },
  },
  {
    id: "pt-apply",
    label: "Get a part-time job",
    emoji: "🧢",
    group: "parttime",
    minAge: 14,
    perYear: 3,
    description: "Hourly work that fits around school",
    disabled: ({ s }) => (partTimeListings(s).some((j) => !partTimeReason(s, j)) ? false : s.player.prison ? "Not from a cell" : "Nothing you qualify for"),
    run: (ctx) => {
      const { s, vars } = ctx;
      const list = partTimeListings(s).filter((j) => !partTimeReason(s, j));
      const j = list.find((x) => x.id === vars.job) ?? (list.length ? pick(s, list) : undefined);
      if (!j) return;
      if (chance(s, partTimeChance(s))) {
        hirePartTime(s, j.id);
        const c = s.player.career;
        result(ctx, { title: "Hired!", emoji: j.emoji, tone: "good", text: `I got a part-time job as ${an(j.title)}! ${c ? `${fmtMoney(Number(c.meta.hourly) || 0)}/hour, ${c.meta.hours} hours a week.` : ""}`, effects: [{ stat: "happiness", d: [3, 7] }] });
      } else {
        result(ctx, { title: "No luck", emoji: j.emoji, tone: "bad", text: `The ${j.title.toLowerCase()} gig went to someone's nephew. It's always someone's nephew.`, effects: [{ stat: "happiness", d: [-4, -1] }] });
      }
    },
  },
  {
    id: "gig-do",
    label: "Do a freelance gig",
    emoji: "🧰",
    group: "gigs",
    minAge: 13,
    perYear: 4,
    description: "One-off cash. You set the rate.",
    disabled: ({ s }) => (GIGS.some((g) => !gigReason(s, g)) ? false : s.player.prison ? "Not from a cell" : "No gigs for you"),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const open = GIGS.filter((g) => !gigReason(s, g));
      const g = open.find((x) => x.id === vars.gig) ?? (open.length ? pick(s, open) : undefined);
      if (!g) return;
      const rateKey: GigRate = vars.rate === "low" || vars.rate === "high" ? vars.rate : "fair";
      const rate = GIG_RATES[rateKey];
      if (!chance(s, rate.odds)) {
        result(ctx, { title: "No takers", emoji: g.emoji, tone: "bad", text: rateKey === "high" ? `I asked for premium rates to ${g.label.toLowerCase()}. Nobody bit. Apparently my "brand" isn't worth that yet.` : `Nobody needed help to ${g.label.toLowerCase()} this week.`, effects: [{ stat: "happiness", d: [-3, 0] }] });
        return;
      }
      const hours = int(s, g.hours[0], g.hours[1]);
      const pay = Math.max(1, Math.round(g.rate * rate.mult * hours * countryById(p.country).wealth));
      count(s, "gigs");
      const lines = [
        `I spent ${hours} hours on a gig (${g.label.toLowerCase()}) and made ${fmtMoney(pay)}. Capitalism!`,
        `${g.label}: ${hours} hours, ${fmtMoney(pay)}, one mildly traumatic story.`,
        `I hustled ${hours} hours (${g.label.toLowerCase()}) for ${fmtMoney(pay)}. My client tipped in compliments.`,
      ];
      result(ctx, { title: "Gig done", emoji: g.emoji, tone: "good", text: pick(s, lines), effects: [{ money: pay }, { stat: "happiness", d: [-2, 2] }] });
    },
  },
  {
    id: "job-work-harder",
    label: "Work harder",
    emoji: "💪",
    group: "job",
    perYear: 3,
    description: "Performance up, stress up",
    when: ({ p }) => isStandardJob(p.career) || p.career?.track === "military" || p.career?.track === "astronaut",
    disabled: ({ p }) => noJob(p) || (isStandardJob(p.career) || p.career?.track === "military" || p.career?.track === "astronaut" ? false : "Not for this career"),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.performance = clamp(c.performance + int(s, 4, 10) + Math.round(p.hidden.discipline / 30));
      c.meta.effort = (Number(c.meta.effort) || 0) + 1;
      addStress(s, int(s, 3, 7));
      const lines = ["I stayed late and answered emails nobody asked me to answer.", "I worked so hard I forgot to eat lunch. My boss noticed. My stomach noticed more.", "I came in early and pretended I always do that.", "I crushed my to-do list, then made a new one just to crush it."];
      result(ctx, { title: "Work harder", emoji: "💪", tone: "good", text: pick(s, lines), effects: [{ stat: "happiness", d: [-3, 0] }] });
    },
  },
  {
    id: "job-slack",
    label: "Slack off",
    emoji: "🛌",
    group: "job",
    perYear: 3,
    description: "Fun now, consequences later",
    when: ({ p }) => isStandardJob(p.career),
    disabled: ({ p }) => stdJob(p),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.performance = clamp(c.performance - int(s, 5, 12));
      c.meta.slack = (Number(c.meta.slack) || 0) + 1;
      addStress(s, -int(s, 4, 9));
      if (chance(s, 0.25)) {
        c.performance = clamp(c.performance - int(s, 5, 10));
        result(ctx, { title: "Caught", emoji: "🛌", tone: "bad", text: "My boss caught me napping under my desk. I said I was 'checking the cables.' It did not land.", effects: [{ stat: "happiness", d: [-4, 0] }] });
      } else {
        const lines = ["I spent the afternoon reorganizing my desktop icons by color. Productive, spiritually.", "I took a two-hour 'bathroom break.' I watched an entire documentary.", "I pretended to be on a call for three hours. Nobody questioned it."];
        result(ctx, { title: "Slacked off", emoji: "🛌", tone: "good", text: pick(s, lines), effects: [{ stat: "happiness", d: [3, 8] }] });
      }
    },
  },
  {
    id: "job-raise",
    label: "Ask for a raise",
    emoji: "💰",
    group: "job",
    perYear: 1,
    when: ({ p }) => isStandardJob(p.career),
    disabled: ({ p }) => stdJob(p) || (p.career && p.career.yearsInRole < 1 && p.career.yearsTotal < 1 ? "Work a year first" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const odds = clamp(0.2 + (c.performance - 50) / 80 + c.yearsInRole * 0.03, 0.05, 0.85);
      if (chance(s, odds)) {
        const pct = int(s, 5, 12);
        if (c.partTime) c.meta.hourly = Math.round((Number(c.meta.hourly) || 0) * (1 + pct / 100) * 100) / 100;
        c.salary = Math.round(c.salary * (1 + pct / 100));
        result(ctx, { title: "Raise!", emoji: "💰", tone: "good", text: `I asked for a raise and got ${pct}%! I celebrated by buying the slightly nicer cereal.`, effects: [{ stat: "happiness", d: [4, 9] }] });
      } else if (c.performance < 30 && chance(s, 0.2)) {
        fireFromJob(s, "after asking for a raise with a performance review like mine");
        s.notices.push({ title: "Bold move", emoji: "🔥", text: "I asked for a raise. They gave me a box for my desk stuff instead.", tone: "bad" });
      } else {
        c.performance = clamp(c.performance - int(s, 3, 8));
        result(ctx, { title: "Denied", emoji: "💰", tone: "bad", text: "I asked for a raise. My boss laughed, then saw my face, then laughed again, quieter.", effects: [{ stat: "happiness", d: [-5, -2] }] });
      }
    },
  },
  {
    id: "job-promotion",
    label: "Ask for a promotion",
    emoji: "📈",
    group: "job",
    perYear: 1,
    when: ({ p }) => isStandardJob(p.career) && !p.career?.partTime,
    disabled: ({ p }) => {
      const no = stdJob(p);
      if (no) return no;
      const c = p.career!;
      if (c.partTime) return "Full-time jobs only";
      if (c.yearsInRole < 1) return "Work a year in this role first";
      if (c.level >= ladderOf(c).length - 1 && (jobById(c.jobId) || c.title.startsWith("Senior "))) return "Already at the top";
      return false;
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const odds = clamp(0.1 + (c.performance - 60) / 60 + c.yearsInRole * 0.05, 0.03, 0.8);
      if (chance(s, odds)) {
        promote(s, true);
        result(ctx, { title: "Promoted!", emoji: "📈", tone: "major", text: `I marched into my boss's office and asked for a promotion. I walked out ${an(c.title)}!`, effects: [{ stat: "happiness", d: [5, 10] }] });
      } else {
        c.performance = clamp(c.performance - int(s, 5, 10));
        result(ctx, { title: "Not yet", emoji: "📈", tone: "bad", text: 'I asked for a promotion. My boss said "let\'s circle back." We will never circle back.', effects: [{ stat: "happiness", d: [-6, -2] }] });
      }
    },
  },
  {
    id: "job-quit",
    label: "Quit",
    emoji: "🚪",
    group: "job",
    description: "Walk out the door",
    disabled: ({ p }) => noJob(p),
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const title = c.title;
      endCareer(s, "quit");
      addStress(s, -15);
      const lines = [`I quit my job as ${an(title)}. I didn't burn the bridge, I just stopped maintaining it.`, `I handed in my resignation as ${an(title)}. My stapler is coming with me.`, `I quit being ${an(title)}. The relief hit me like a warm towel.`];
      result(ctx, { title: "Quit", emoji: "🚪", text: pick(s, lines), effects: [{ stat: "happiness", d: [2, 8] }] });
    },
  },
  {
    id: "job-retire",
    label: "Retire",
    emoji: "🏖️",
    group: "job",
    minAge: 18,
    description: "Pension if 10+ years and decent performance",
    when: ({ p }) => isStandardJob(p.career) && !p.career?.partTime,
    disabled: ({ p }) => stdJob(p) || (p.career?.partTime ? "Full-time jobs only" : false),
    run: (ctx) => {
      const { s } = ctx;
      const pension = retire(s);
      s.notices.push({ title: "Retired", emoji: "🏖️", tone: "major", text: pension > 0 ? `I'm officially retired with a ${fmtMoney(pension)}/year pension.` : "I'm officially retired. No pension, but my calendar is gloriously empty." });
    },
  },
  // ---- boss & coworkers (per NPC) ----
  {
    id: "job-boss-feedback",
    label: "Ask for feedback",
    emoji: "🗒️",
    group: "job-boss",
    perYear: 1,
    when: ({ npc }) => npc?.role === "boss",
    disabled: ({ p, npc }) => (npc?.role !== "boss" ? "Bosses only" : noJob(p)),
    run: (ctx) => {
      const { s, p, npc } = ctx;
      const good = chance(s, 0.4 + (npc?.relationship ?? 50) / 200);
      if (good && p.career) p.career.performance = clamp(p.career.performance + int(s, 3, 7));
      result(ctx, good ? { title: "Feedback", emoji: "🗒️", tone: "good", text: "{npc} gave me genuinely useful feedback. I'm annoyed at how much it helped.", effects: [{ rel: [3, 8] }] } : { title: "Feedback", emoji: "🗒️", text: '{npc} said I should "lean into synergy." I nodded like I knew what that meant.', effects: [{ rel: [0, 3] }] });
    },
  },
  {
    id: "job-boss-suckup",
    label: "Suck up",
    emoji: "🍩",
    group: "job-boss",
    perYear: 1,
    when: ({ npc }) => npc?.role === "boss",
    disabled: ({ p, npc }) => (npc?.role !== "boss" ? "Bosses only" : noJob(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.65)) {
        if (p.career) p.career.performance = clamp(p.career.performance + int(s, 1, 4));
        result(ctx, { title: "Brown-nosing", emoji: "🍩", tone: "good", text: "I brought {npc} {his} favorite donuts and laughed at all {his} jokes. Even the one about spreadsheets.", effects: [{ rel: [6, 12] }] });
      } else {
        result(ctx, { title: "Too much", emoji: "🍩", tone: "bad", text: "I complimented {npc}'s leadership in front of everyone. A coworker audibly gagged.", effects: [{ rel: [-2, 2] }] });
      }
    },
  },
  {
    id: "job-boss-complain",
    label: "Complain about workload",
    emoji: "😤",
    group: "job-boss",
    perYear: 1,
    when: ({ npc }) => npc?.role === "boss",
    disabled: ({ p, npc }) => (npc?.role !== "boss" ? "Bosses only" : noJob(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.45)) {
        addStress(s, -int(s, 8, 15));
        result(ctx, { title: "Lighter load", emoji: "😤", tone: "good", text: "I told {npc} I was drowning. {He} actually took two projects off my plate. Unprecedented.", effects: [{ rel: [-2, 2] }] });
      } else {
        if (p.career) p.career.performance = clamp(p.career.performance - int(s, 2, 6));
        addStress(s, int(s, 2, 5));
        result(ctx, { title: "Noted", emoji: "😤", tone: "bad", text: '{npc} listened, nodded, then gave me another project "to take my mind off things."', effects: [{ rel: [-8, -3] }] });
      }
    },
  },
  {
    id: "job-cw-lunch",
    label: "Grab lunch",
    emoji: "🥪",
    group: "job-coworker",
    perYear: 2,
    when: ({ npc }) => npc?.role === "coworker",
    disabled: ({ p, npc }) => (npc?.role !== "coworker" ? "Coworkers only" : noJob(p)),
    run: (ctx) => {
      const { s } = ctx;
      addStress(s, -int(s, 2, 5));
      const lines = ["{npc} and I grabbed lunch and roasted the office printer for an hour.", "I had lunch with {npc}. {He} told me which meetings are secretly optional. Gold.", "{npc} and I split a pizza and an existential crisis."];
      result(ctx, { title: "Lunch", emoji: "🥪", tone: "good", text: pick(s, lines), effects: [{ rel: [5, 12] }, { stat: "happiness", d: [2, 5] }] });
    },
  },
  {
    id: "job-cw-gossip",
    label: "Gossip with",
    emoji: "🫢",
    group: "job-coworker",
    perYear: 1,
    when: ({ npc }) => npc?.role === "coworker",
    disabled: ({ p, npc }) => (npc?.role !== "coworker" ? "Coworkers only" : noJob(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.75)) {
        result(ctx, { title: "Gossip", emoji: "🫢", tone: "good", text: "{npc} told me who's secretly dating in accounting. I will take this to my grave. Or lunch.", effects: [{ rel: [4, 9] }, { stat: "happiness", d: [1, 4] }] });
      } else {
        if (p.career) p.career.performance = clamp(p.career.performance - int(s, 3, 8));
        result(ctx, { title: "Overheard", emoji: "🫢", tone: "bad", text: "The person we were gossiping about was standing right behind us. HR has scheduled a 'quick chat.'", effects: [{ rel: [-2, 4] }, { stat: "happiness", d: [-5, -2] }] });
      }
    },
  },
  {
    id: "job-cw-report",
    label: "Report to HR",
    emoji: "🚩",
    group: "job-coworker",
    perYear: 1,
    when: ({ npc }) => npc?.role === "coworker",
    disabled: ({ p, npc }) => (npc?.role !== "coworker" ? "Coworkers only" : noJob(p)),
    run: (ctx) => {
      const { s, p, npc } = ctx;
      if (npc && chance(s, 0.5)) {
        if (p.career) p.career.performance = clamp(p.career.performance + int(s, 2, 5));
        const name = npc.first;
        dismissNpcs(s, [npc]);
        result({ s, p, vars: { who: name } }, { title: "HR", emoji: "🚩", tone: "good", text: "I reported {who} to HR. {who} was walked out by security an hour later. The office is quieter. Too quiet." });
      } else {
        result(ctx, { title: "HR", emoji: "🚩", tone: "bad", text: "I reported {npc} to HR. HR said it was 'a misunderstanding' and now {npc} knows it was me.", effects: [{ rel: [-30, -15] }] });
      }
    },
  },
  {
    id: "job-cw-prank",
    label: "Prank",
    emoji: "🪤",
    group: "job-coworker",
    perYear: 1,
    when: ({ npc }) => npc?.role === "coworker",
    disabled: ({ p, npc }) => (npc?.role !== "coworker" ? "Coworkers only" : noJob(p)),
    run: (ctx) => {
      const { s, p } = ctx;
      if (chance(s, 0.6)) {
        result(ctx, { title: "Office prank", emoji: "🪤", tone: "good", text: "I wrapped {npc}'s entire desk in sticky notes. {He} laughed. The whole floor laughed. Morale: restored.", effects: [{ rel: [-2, 6] }, { stat: "happiness", d: [3, 7] }] });
      } else {
        if (p.career) p.career.performance = clamp(p.career.performance - int(s, 4, 10));
        result(ctx, { title: "Office prank", emoji: "🪤", tone: "bad", text: "I put a whoopee cushion on {npc}'s chair. It was actually the CEO's chair. {npc} was fine. I was not.", effects: [{ rel: [-6, 0] }] });
      }
    },
  },
]);

// ---------------------------------------------------------------------------
// Military track
// ---------------------------------------------------------------------------

export const BRANCHES = [
  { id: "army", name: "Army", emoji: "🪖", naval: false },
  { id: "navy", name: "Navy", emoji: "⚓", naval: true },
  { id: "air", name: "Air Force", emoji: "✈️", naval: false },
  { id: "marines", name: "Marine Corps", emoji: "🦅", naval: false },
  { id: "coast", name: "Coast Guard", emoji: "🛟", naval: true },
] as const;
export const branchById = (id: unknown) => BRANCHES.find((b) => b.id === id);
const ENLISTED = ["Private", "Private First Class", "Corporal", "Sergeant", "Staff Sergeant", "Master Sergeant", "Sergeant Major"];
const NAVAL_ENLISTED = ["Seaman Recruit", "Seaman", "Petty Officer Third Class", "Petty Officer Second Class", "Petty Officer First Class", "Chief Petty Officer", "Master Chief"];
const OFFICER = ["Second Lieutenant", "First Lieutenant", "Captain", "Major", "Lieutenant Colonel", "Colonel", "General"];
const NAVAL_OFFICER = ["Ensign", "Lieutenant Junior Grade", "Lieutenant", "Lieutenant Commander", "Commander", "Captain", "Admiral"];

export function militaryRanks(c: Career): string[] {
  const naval = !!branchById(c.meta.branch)?.naval;
  return c.meta.officer ? (naval ? NAVAL_OFFICER : OFFICER) : naval ? NAVAL_ENLISTED : ENLISTED;
}
function militaryPay(s: GameState, c: Career): number {
  return scaled(s, c.meta.officer ? 52_000 + c.level * 24_000 : 26_000 + c.level * 7_500);
}
export function deployRisk(p: Player): number {
  return clamp(0.03 - p.hidden.athleticism / 5000 - (p.career?.performance ?? 50) / 10000, 0.008, 0.03);
}
export function militaryReason(s: GameState): string | false {
  const p = s.player;
  const free = freeForTrack(s, "military");
  if (free) return free;
  if (p.age < 18) return "Age 18+";
  if (p.age > 35) return "Age 35 or under";
  if (!p.education.highSchoolGrad) return "High school diploma or GED";
  if (hasFelony(p)) return "No felony record";
  if (isFugitive(p)) return "Wanted by the police";
  if (p.stats.health < 40) return "Health 40+";
  if (p.flags.dishonorable) return "Dishonorably discharged";
  return false;
}
export const militaryOdds = (s: GameState) => clamp(0.55 + s.player.hidden.athleticism / 200 + s.player.stats.health / 400, 0.1, 0.97);

function militaryYear(s: GameState) {
  const p = s.player;
  const c = p.career!;
  c.yearsInRole += 1;
  c.yearsTotal += 1;
  count(s, "yearsWorked");
  const effort = Number(c.meta.effort) || 0;
  c.meta.effort = 0;
  c.performance = clamp(c.performance + int(s, -6, 3) + effort * 2);
  addStress(s, int(s, 2, 6));
  c.salary = militaryPay(s, c);
  payNet(s, c.salary, (net) => `The ${branchById(c.meta.branch)?.name ?? "military"} paid me ${fmtMoney(net)} as ${an(c.title)}.`);
  const ranks = militaryRanks(c);
  if (c.level < ranks.length - 1 && c.performance >= 65 && c.yearsInRole >= 2 && chance(s, 0.4)) {
    c.level += 1;
    c.title = ranks[c.level];
    c.yearsInRole = 0;
    c.salary = militaryPay(s, c);
    count(s, "promotions");
    log(s, `🎖️ I was promoted to ${c.title}!`, "major");
  }
  if (c.performance <= 15 && chance(s, 0.3)) {
    endCareer(s, "fired", "I was given a general discharge for poor conduct. The drill sergeant didn't even yell. That was worse.");
    return;
  }
  if (p.age >= 60) {
    dischargeMilitary(s, true);
    return;
  }
  if (chance(s, 0.25)) queueEvent(s, "mil-deploy-call");
}

/** Honorable discharge (pension after 20 years). */
export function dischargeMilitary(s: GameState, mandatory = false) {
  const p = s.player;
  const c = p.career;
  if (!c || c.track !== "military") return;
  const years = c.yearsTotal;
  const title = c.title;
  let pension = 0;
  if (years >= 20) {
    pension = Math.round((c.salary * 0.5) / 100) * 100;
    p.pension = Math.max(p.pension || 0, pension);
    p.retired = true;
  }
  p.flags.veteran = true;
  endCareer(s, "retired");
  addStress(s, -15);
  log(s, `🎖️ ${mandatory ? "I aged out of service and was" : "I was"} honorably discharged as ${an(title)} after ${years} ${years === 1 ? "year" : "years"}.${pension ? ` Military pension: ${fmtMoney(pension)}/year.` : ""}`, "major");
}

registerTrack({
  id: "military",
  name: "Military",
  emoji: "🪖",
  blurb: "Enlist, rank up, deploy, retire with honors",
  hint: "18-35, diploma/GED, no felonies. Officers need a degree.",
  startReason: militaryReason,
  startOdds: militaryOdds,
  startAction: "mil-enlist",
  startLabel: "Enlist",
  group: "track:military",
  yearly: militaryYear,
  bars: (s) => [{ label: "Performance", value: s.player.career?.performance ?? 0, emoji: "🎖️" }],
  info: (s) => {
    const c = s.player.career;
    if (!c) return [];
    return [`${branchById(c.meta.branch)?.name ?? "Service"} · ${c.meta.officer ? "Officer" : "Enlisted"}`, `Service: ${c.yearsTotal} yrs · Deployments: ${Number(c.meta.deployments) || 0} · Medals: ${Number(c.meta.medals) || 0}`];
  },
  onEnd: (s, why) => {
    if (why === "prison") {
      s.player.flags.dishonorable = true;
      log(s, "I was dishonorably discharged while in prison.", "bad");
    }
  },
  order: 6,
});

registerActions([
  {
    id: "mil-enlist",
    label: "Enlist",
    emoji: "🪖",
    group: "special",
    minAge: 18,
    disabled: ({ s }) => militaryReason(s),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const branch = branchById(vars.branch) ?? pick(s, BRANCHES);
      if (!chance(s, militaryOdds(s))) {
        result(ctx, { title: "Medical", emoji: "🩺", tone: "bad", text: `The ${branch.name} recruiter watched me do one push-up and gently suggested a desk job somewhere else.`, effects: [{ stat: "happiness", d: [-6, -2] }] });
        return;
      }
      const officer = hasBachelor(p);
      startTrack(s, "military", { title: "", company: `${countryById(p.country).name} ${branch.name}`, meta: { branch: branch.id, officer, deployments: 0, medals: 0 }, performance: 55 });
      const c = p.career!;
      c.title = militaryRanks(c)[0];
      c.salary = militaryPay(s, c);
      spawnWorkNpcs(s, officer ? "Colonel" : "Drill Sergeant", c.title, 2);
      result(ctx, { title: "Enlisted", emoji: branch.emoji, tone: "major", text: `I enlisted in the ${branch.name} as ${an(c.title)}! My haircut is now a suggestion of a haircut.`, effects: [{ hidden: "discipline", d: [3, 8] }, { stat: "health", d: [1, 4] }] });
    },
  },
  {
    id: "mil-train",
    label: "Train hard",
    emoji: "🏃",
    group: "track:military",
    perYear: 2,
    when: ({ p }) => p.career?.track === "military",
    disabled: ({ p }) => (p.career?.track !== "military" ? "Military only" : p.prison ? "Not from a cell" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.career!.performance = clamp(p.career!.performance + int(s, 4, 9));
      result(ctx, { title: "Training", emoji: "🏃", tone: "good", text: pick(s, ["I ran the obstacle course until the mud and I became one.", "I did so many push-ups my arms filed for divorce.", "I aced the marksmanship drill. The paper target never stood a chance."]), effects: [{ hidden: "athleticism", d: [1, 4] }, { stat: "health", d: [0, 3] }, { stat: "happiness", d: [-3, 0] }] });
    },
  },
  {
    id: "mil-deploy",
    label: "Volunteer for deployment",
    emoji: "🪂",
    group: "track:military",
    perYear: 1,
    when: ({ p }) => p.career?.track === "military",
    disabled: ({ p }) => (p.career?.track !== "military" ? "Military only" : p.prison ? "Not from a cell" : false),
    run: (ctx) => doDeployment(ctx),
  },
  {
    id: "mil-discharge",
    label: "Request honorable discharge",
    emoji: "📜",
    group: "track:military",
    when: ({ p }) => p.career?.track === "military",
    disabled: ({ p }) => (p.career?.track !== "military" ? "Military only" : p.career.yearsTotal < 4 ? `Serve 4 years first (${p.career.yearsTotal}/4)` : p.career.performance < 35 ? "Performance too low" : false),
    run: (ctx) => {
      dischargeMilitary(ctx.s);
      ctx.s.notices.push({ title: "Discharged", emoji: "📜", tone: "major", text: "I hung up my uniform with honors. My posture will never recover." });
    },
  },
  {
    id: "mil-awol",
    label: "Go AWOL",
    emoji: "🏃‍♂️",
    group: "track:military",
    when: ({ p }) => p.career?.track === "military",
    disabled: ({ p }) => (p.career?.track !== "military" ? "Military only" : false),
    run: (ctx) => {
      const { s, p } = ctx;
      p.flags.dishonorable = true;
      endCareer(s, "quit");
      result(ctx, { title: "AWOL", emoji: "🏃‍♂️", tone: "bad", text: "I walked off base and kept walking. Dishonorable discharge, a criminal record, and the best nap of my life.", effects: [{ record: "desertion" }, { hidden: "karma", d: -5 }, { stat: "happiness", d: [0, 6] }] });
    },
  },
]);

function doDeployment(ctx: Ctx) {
  const { s, p } = ctx;
  const c = p.career;
  if (!c || c.track !== "military") return;
  c.meta.deployments = (Number(c.meta.deployments) || 0) + 1;
  const place = pick(s, ["a desert outpost", "a frozen mountain base", "a jungle supply route", "an aircraft carrier", "a remote island radar station", "a humanitarian relief zone"]);
  const roll = int(s, 1, 1000) / 1000;
  const risk = deployRisk(p);
  if (roll < risk) {
    result(ctx, { title: "Deployment", emoji: "🕯️", tone: "bad", text: `I was deployed to ${place}. I didn't come home.`, effects: [{ die: "a military deployment" }] });
    return;
  }
  if (roll < risk + 0.12) {
    c.performance = clamp(c.performance + 5);
    result(ctx, { title: "Wounded", emoji: "🩹", tone: "bad", text: `I was wounded on deployment at ${place}. I'll recover, mostly. The scar has a great story.`, effects: [{ stat: "health", d: [-25, -10] }, { stat: "happiness", d: [-10, -4] }] });
    addStress(s, int(s, 8, 15));
    return;
  }
  if (roll < risk + 0.3) {
    c.meta.medals = (Number(c.meta.medals) || 0) + 1;
    c.performance = clamp(c.performance + int(s, 10, 18));
    result(ctx, { title: "Medal!", emoji: "🎖️", tone: "major", text: `I was deployed to ${place} and earned a Medal of Valor for keeping my unit alive. My mom cried. I cried. The general almost cried.`, effects: [{ fame: [1, 4] }, { stat: "happiness", d: [5, 10] }] });
    return;
  }
  c.performance = clamp(c.performance + int(s, 5, 10));
  addStress(s, int(s, 3, 8));
  result(ctx, { title: "Deployment", emoji: "🪂", text: `I served a tour at ${place}. Long days, bad coffee, good people. I came home changed.`, effects: [{ stat: "happiness", d: [-6, 0] }] });
}

// The yearly "you're being deployed" popup.
registerEvents([
  {
    id: "mil-deploy-call",
    manual: true,
    tag: "Military",
    title: "ORDERS",
    emoji: "📨",
    when: ({ p }) => p.career?.track === "military",
    text: (ctx) => `My unit got deployment orders. Risk of not coming back: about ${Math.round(deployRisk(ctx.p) * 1000) / 10}%. What do I do?`,
    choices: [
      { label: "Ship out", emoji: "🪂", outcomes: [{ text: "I packed my bag and kissed the ground goodbye.", effects: [{ fn: (ctx) => doDeployment(ctx) }] }] },
      {
        label: "Request a desk assignment",
        emoji: "🗄️",
        outcomes: [
          { weight: 2, text: "They put me on paperwork duty stateside. My stapler and I have never been closer.", effects: [{ fn: ({ p }) => void (p.career && (p.career.performance = clamp(p.career.performance - 6))) }] },
          { weight: 1, text: "Request denied. I shipped out anyway.", tone: "bad", effects: [{ fn: (ctx) => doDeployment(ctx) }] },
        ],
      },
    ],
  },
]);

// ---------------------------------------------------------------------------
// Astronaut track
// ---------------------------------------------------------------------------

const ASTRO_LADDER: Rung[] = [r("Astronaut Candidate", 85, 110), r("Mission Specialist", 110, 140), r("Flight Engineer", 140, 170), r("Mission Commander", 170, 210), r("Chief Astronaut", 210, 260)];

export type AstroStep = "degree" | "flight" | "academy" | "academy-active" | "interview" | "agency";
/** Where the player is on the astronaut path. */
export function astroStep(s: GameState): AstroStep {
  const p = s.player;
  const c = p.career;
  if (c?.track === "astronaut") {
    const phase = String(c.meta.phase ?? "academy");
    if (phase === "agency") return "agency";
    if (phase === "graduate") return "interview";
    return "academy-active";
  }
  if (!hasStemDegree(p)) return "degree";
  if (!hasPilotLicense(p)) return "flight";
  return "academy";
}
export const flightSchoolCost = (s: GameState) => scaled(s, 9_000);
export const academyOdds = (s: GameState) => clamp(0.15 + s.player.stats.smarts / 200 + s.player.stats.health / 400 + s.player.hidden.athleticism / 400, 0.05, 0.92);
export function astroReason(s: GameState): string | false {
  const p = s.player;
  const step = astroStep(s);
  if (p.prison) return "Not from a cell";
  if (step === "agency" || step === "academy-active") return "Already on the path";
  if (step === "interview") return false;
  if (p.age < 18) return "Age 18+";
  if (isStudent(p)) return "Finish school first";
  if (step === "degree") return "Needs a STEM degree (science, tech, engineering, math)";
  if (step === "flight") return p.money < flightSchoolCost(s) ? `Flight school costs ${fmtMoney(flightSchoolCost(s))}` : false;
  if (p.age > 45) return "Academy takes applicants up to 45";
  if (p.stats.health < 50) return "Health 50+";
  if (p.career && !p.career.partTime) return "Quit your current job first";
  return false;
}
const MISSION_NAMES = ["Halcyon", "Perihelion", "Bluebird", "Starling", "Long Night", "Tern", "Driftwood", "Kestrel", "Polaris Run", "Quiet Orbit"];

registerTrack({
  id: "astronaut",
  name: "Astronaut",
  emoji: "🚀",
  blurb: "STEM degree → flight school → academy → space",
  hint: (s) => {
    const st = astroStep(s);
    if (st === "degree") return "Step 1: earn a STEM degree";
    if (st === "flight") return "Step 2: flight school (pilot's license)";
    if (st === "academy") return "Step 3: apply to the Space Academy (2 years)";
    if (st === "interview") return "Step 4: agency interview";
    return "Fly missions, rank up";
  },
  startReason: astroReason,
  startOdds: (s) => (astroStep(s) === "academy" ? academyOdds(s) : astroStep(s) === "flight" ? clamp(0.4 + s.player.stats.smarts / 150, 0.1, 0.95) : 1),
  startAction: "astro-next",
  startLabel: (s) => ({ degree: "Get a STEM degree", flight: "Flight school", academy: "Apply to academy", "academy-active": "In training", interview: "Agency interview", agency: "Astronaut" })[astroStep(s)],
  group: "track:astronaut",
  yearly: (s) => {
    const p = s.player;
    const c = p.career!;
    c.yearsInRole += 1;
    c.yearsTotal += 1;
    count(s, "yearsWorked");
    const phase = String(c.meta.phase ?? "academy");
    payNet(s, c.salary, (net) => (phase === "agency" ? `The space agency paid me ${fmtMoney(net)} as ${an(c.title)}.` : `My academy stipend paid ${fmtMoney(net)}.`));
    if (phase === "academy") {
      const avg = ((Number(c.meta.fit) || 0) + (Number(c.meta.flight) || 0) + (Number(c.meta.tech) || 0)) / 3;
      c.performance = clamp(Math.round(avg));
      if (c.yearsInRole >= 2) {
        if (avg >= 60) {
          c.meta.phase = "graduate";
          c.title = "Academy Graduate";
          log(s, "🎓 I graduated from the Space Academy! Next: the agency interview.", "major");
          queueAstroInterview(s);
        } else if (avg < 40 || c.yearsInRole >= 3) {
          endCareer(s, "fired", "I washed out of the Space Academy. Gravity wins this round.");
        } else {
          log(s, "My academy scores weren't quite there. They gave me one more year to shape up.", "bad");
        }
      }
      return;
    }
    if (phase === "graduate") {
      if (chance(s, 0.5)) queueAstroInterview(s);
      return;
    }
    // agency
    c.performance = clamp(c.performance + int(s, -6, 3) + (Number(c.meta.effort) || 0) * 2);
    c.meta.effort = 0;
    c.salary = Math.round(c.salary * 1.04);
    addStress(s, int(s, 1, 4));
    if (c.performance <= 15 && chance(s, 0.3)) endCareer(s, "fired", "The agency grounded me permanently. I now look at the sky with complicated feelings.");
  },
  bars: (s) => {
    const c = s.player.career;
    if (!c) return [];
    if (c.meta.phase === "academy") return [{ label: "Fitness", value: Number(c.meta.fit) || 0, emoji: "🏃" }, { label: "Flight", value: Number(c.meta.flight) || 0, emoji: "🛩️" }, { label: "Technical", value: Number(c.meta.tech) || 0, emoji: "🧮" }];
    return [{ label: "Performance", value: c.performance, emoji: "🚀" }];
  },
  info: (s) => {
    const c = s.player.career;
    if (!c) return [];
    if (c.meta.phase === "academy") return [`Academy year ${Math.min(2, c.yearsInRole + 1)} of 2 · Need 60% average to graduate`];
    if (c.meta.phase === "graduate") return ["Waiting on the agency interview"];
    return [`Missions flown: ${Number(c.meta.missions) || 0}`];
  },
  order: 5,
});

export function queueAstroInterview(s: GameState) {
  const ids = ["astro-q-1", "astro-q-2", "astro-q-3", "astro-q-4", "astro-q-5"];
  return queueEvent(s, pick(s, ids));
}

function joinAgency(s: GameState) {
  const p = s.player;
  const c = p.career;
  if (!c || c.track !== "astronaut") return;
  c.meta.phase = "agency";
  c.level = 0;
  c.title = ASTRO_LADDER[0].title;
  c.salary = rollPay(s, ASTRO_LADDER[0]);
  c.yearsInRole = 0;
  c.performance = 60;
  c.company = `${countryById(p.country).name} Space Agency`;
  spawnWorkNpcs(s, "Flight Director", "Astronaut", 2);
}

/** Fly a mission. Returns "died" | "anomaly" | "success". */
export function flyMission(ctx: Ctx): "died" | "anomaly" | "success" | "none" {
  const { s, p } = ctx;
  const c = p.career;
  if (!c || c.track !== "astronaut" || c.meta.phase !== "agency") return "none";
  const name = `${pick(s, MISSION_NAMES)}-${int(s, 1, 12)}`;
  const risk = missionRisk(p);
  const roll = int(s, 1, 1000) / 1000;
  if (roll < risk) {
    result(ctx, { title: name, emoji: "🌌", tone: "bad", text: `Mission ${name} launched beautifully. Something went wrong on reentry. I became part of the sky.`, effects: [{ die: "a spacecraft malfunction" }] });
    return "died";
  }
  if (roll < risk + 0.12) {
    result(ctx, { title: name, emoji: "🛰️", tone: "bad", text: `Mission ${name} had a "minor anomaly." The anomaly was me, floating, screaming, for six minutes. We made it home.`, effects: [{ stat: "health", d: [-15, -5] }, { stat: "happiness", d: [-6, 0] }, { fame: [2, 5] }] });
    addStress(s, int(s, 8, 14));
    return "anomaly";
  }
  const missions = (Number(c.meta.missions) || 0) + 1;
  c.meta.missions = missions;
  count(s, "missions");
  c.performance = clamp(c.performance + int(s, 8, 15));
  result(ctx, { title: name, emoji: "🚀", tone: "major", text: pick(s, [`Mission ${name} was a success! I saw the curve of the Earth and briefly understood everything.`, `I spent three weeks in orbit on Mission ${name}. I can now drink juice out of the air.`, `Mission ${name}: flawless. I waved at my hometown. Nobody waved back, but I felt it.`]), effects: [{ fame: [5, 12] }, { stat: "happiness", d: [8, 15] }] });
  if (c.level < ASTRO_LADDER.length - 1 && missions >= (c.level + 1) * 2) {
    c.level += 1;
    c.title = ASTRO_LADDER[c.level].title;
    c.salary = Math.max(c.salary, rollPay(s, ASTRO_LADDER[c.level]));
    count(s, "promotions");
    log(s, `📈 I was promoted to ${c.title}!`, "major");
  }
  return "success";
}
export const missionRisk = (p: Player) => clamp(0.025 - ((p.career?.performance ?? 50) / 100) * 0.012, 0.008, 0.025);

const astroQ = (id: string, q: string, answers: [string, boolean][]): EventDef => ({
  id,
  manual: true,
  tag: "Space Agency",
  title: "AGENCY INTERVIEW",
  emoji: "🧑‍🚀",
  when: ({ p }) => p.career?.track === "astronaut",
  text: `The selection panel peered at me over their glasses. Final question: "${q}"`,
  choices: answers.map(([label, ok]) => ({
    label,
    outcomes: ok
      ? [{ text: "Correct! The panel exchanged a look. Welcome to the space agency, Astronaut Candidate.", tone: "major" as const, effects: [{ fn: ({ s }: Ctx) => joinAgency(s) }, { stat: "happiness" as const, d: [10, 18] as [number, number] }] }]
      : [{ text: "Wrong. The panel thanked me for my time in the tone people use for funerals. I can reapply next year.", tone: "bad" as const, effects: [{ stat: "happiness" as const, d: [-10, -4] as [number, number] }] }],
  })),
});
registerEvents([
  astroQ("astro-q-1", "Roughly how long does sunlight take to reach Earth?", [["About 8 minutes", true], ["About 8 seconds", false], ["About 8 hours", false]]),
  astroQ("astro-q-2", "Which planet has the shortest day in our solar system?", [["Jupiter", true], ["Mercury", false], ["Mars", false]]),
  astroQ("astro-q-3", "What's the closest star to Earth?", [["The Sun", true], ["Proxima Centauri", false], ["Sirius", false]]),
  astroQ("astro-q-4", "Which planet is famous for a giant storm called the Great Red Spot?", [["Jupiter", true], ["Saturn", false], ["Neptune", false]]),
  astroQ("astro-q-5", "On the Moon, would a feather and a hammer dropped together land...", [["At the same time", true], ["Hammer first", false], ["Feather first", false]]),
]);

registerActions([
  {
    id: "astro-next",
    label: "Astronaut: next step",
    emoji: "🚀",
    group: "special",
    minAge: 18,
    disabled: ({ s }) => astroReason(s),
    run: (ctx) => {
      const { s, p } = ctx;
      const step = astroStep(s);
      if (step === "flight") {
        const cost = flightSchoolCost(s);
        if (chance(s, clamp(0.4 + p.stats.smarts / 150, 0.1, 0.95))) {
          p.flags.astroPilot = true;
          result(ctx, { title: "Flight school", emoji: "🛩️", tone: "good", text: "I logged 40 hours in a tiny plane and passed my pilot's license exam. I now say 'roger' unironically.", effects: [{ money: -cost }, { stat: "happiness", d: [5, 10] }] });
        } else {
          result(ctx, { title: "Flight school", emoji: "🛩️", tone: "bad", text: "I failed my flight test. I landed on the runway, just not the one they asked for.", effects: [{ money: -cost }, { stat: "happiness", d: [-6, -2] }] });
        }
        return;
      }
      if (step === "academy") {
        if (chance(s, academyOdds(s))) {
          startTrack(s, "astronaut", { title: "Space Academy Cadet", company: "Space Academy", salary: scaled(s, 30_000), meta: { phase: "academy", fit: int(s, 25, 45), flight: int(s, 30, 50), tech: int(s, 25, 45) } });
          result(ctx, { title: "Space Academy", emoji: "🧑‍🚀", tone: "major", text: "I got into the Space Academy! Two years of centrifuges, simulators and vomit bags await.", effects: [{ stat: "happiness", d: [8, 14] }] });
        } else {
          result(ctx, { title: "Rejected", emoji: "🧑‍🚀", tone: "bad", text: "The Space Academy rejected me. The letter came on very thin, very earthbound paper.", effects: [{ stat: "happiness", d: [-8, -3] }] });
        }
        return;
      }
      if (step === "interview") {
        if (!queueAstroInterview(s)) result(ctx, { title: "Agency", emoji: "🧑‍🚀", text: "The agency's phone lines were busy. I'll try again." });
        return;
      }
      result(ctx, { title: "Astronaut", emoji: "🚀", text: "I need a STEM degree before anyone lets me near a rocket." });
    },
  },
  ...(["fit", "flight", "tech"] as const).map((k) => ({
    id: `astro-train-${k}`,
    label: k === "fit" ? "Fitness training" : k === "flight" ? "Flight simulator" : "Technical study",
    emoji: k === "fit" ? "🏋️" : k === "flight" ? "🕹️" : "🧮",
    group: "track:astronaut",
    perYear: 2,
    when: ({ p }: Ctx) => p.career?.track === "astronaut" && p.career.meta.phase === "academy",
    disabled: ({ p }: Ctx) => (p.career?.track !== "astronaut" || p.career.meta.phase !== "academy" ? "Academy cadets only" : false),
    run: (ctx: Ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      const stat = k === "fit" ? p.hidden.athleticism : p.stats.smarts;
      const gain = int(s, 6, 12) + Math.round(stat / 25);
      c.meta[k] = clamp((Number(c.meta[k]) || 0) + gain);
      const text = k === "fit" ? "I survived the centrifuge without passing out. Mostly." : k === "flight" ? "I landed the simulator on Mars. Then I landed it on Mars right-side up." : "I memorized orbital mechanics until I dreamed in equations.";
      result(ctx, { title: "Training", emoji: k === "fit" ? "🏋️" : k === "flight" ? "🕹️" : "🧮", tone: "good", text, effects: k === "fit" ? [{ hidden: "athleticism", d: [1, 3] }] : [{ stat: "smarts", d: [0, 2] }] });
    },
  })),
  {
    id: "astro-mission",
    label: "Fly a mission",
    emoji: "🚀",
    group: "track:astronaut",
    perYear: 1,
    when: ({ p }) => p.career?.track === "astronaut" && p.career.meta.phase === "agency",
    disabled: ({ p }) => (p.career?.track !== "astronaut" || p.career.meta.phase !== "agency" ? "Agency astronauts only" : p.stats.health < 40 ? "Health 40+ to fly" : false),
    run: (ctx) => void flyMission(ctx),
  },
  {
    id: "astro-reapply",
    label: "Reapply to the agency",
    emoji: "📨",
    group: "track:astronaut",
    perYear: 1,
    when: ({ p }) => p.career?.track === "astronaut" && p.career.meta.phase === "graduate",
    disabled: ({ p }) => (p.career?.track !== "astronaut" || p.career.meta.phase !== "graduate" ? "Academy graduates only" : false),
    run: ({ s }) => void queueAstroInterview(s),
  },
]);

// ---------------------------------------------------------------------------
// Street hustle track
// ---------------------------------------------------------------------------

export const HUSTLES = [
  { id: "busk", name: "Busking", emoji: "🎸", base: 45 },
  { id: "goods", name: "Selling homemade goods", emoji: "🧁", base: 60 },
  { id: "dogs", name: "Dog walking", emoji: "🐕", base: 55 },
  { id: "magic", name: "Street magic", emoji: "🎩", base: 50 },
  { id: "thrift", name: "Thrift flipping", emoji: "🧥", base: 70 },
  { id: "portraits", name: "Caricature portraits", emoji: "🖍️", base: 55 },
] as const;
export const SPOTS = [
  { id: "plaza", name: "Downtown plaza", traffic: 1.4, risk: 0.15 },
  { id: "park", name: "City park", traffic: 1.0, risk: 0.05 },
  { id: "station", name: "Train station", traffic: 1.6, risk: 0.22 },
  { id: "boardwalk", name: "Boardwalk", traffic: 1.2, risk: 0.08 },
  { id: "market", name: "Farmers market", traffic: 0.9, risk: 0.02 },
] as const;
export const hustleById = (id: unknown) => HUSTLES.find((h) => h.id === id);
export const spotById = (id: unknown) => SPOTS.find((x) => x.id === id);
const HUSTLE_TITLES = ["Corner Hustler", "Neighborhood Fixture", "Side-Hustle Boss", "Hustle Empire CEO"];
const hustleLevel = (rep: number) => (rep >= 75 ? 3 : rep >= 50 ? 2 : rep >= 25 ? 1 : 0);

export function hustleReason(s: GameState): string | false {
  const p = s.player;
  const free = freeForTrack(s, "hustle");
  if (free) return free;
  if (p.age < 16) return "Age 16+";
  return false;
}

registerTrack({
  id: "hustle",
  name: "Street Hustle",
  emoji: "🛹",
  blurb: "Busk, bake, walk dogs, build a side-hustle empire",
  hint: "Age 16+. No degree, no boss, no problem.",
  startReason: hustleReason,
  startAction: "hustle-start",
  startLabel: "Hit the streets",
  group: "track:hustle",
  yearly: (s) => {
    const p = s.player;
    const c = p.career!;
    c.yearsInRole += 1;
    c.yearsTotal += 1;
    count(s, "yearsWorked");
    const rep = Number(c.meta.rep) || 0;
    c.meta.rep = clamp(rep - int(s, 0, 4));
    const crew = Number(c.meta.crew) || 0;
    if (crew > 0) {
      const gross = crew * scaled(s, int(s, 6_000, 12_000));
      c.salary = gross;
      payNet(s, gross, (net) => `My hustle crew of ${crew} brought in ${fmtMoney(net)} after taxes.`, "good");
      if (chance(s, 0.12)) {
        c.meta.crew = crew - 1;
        log(s, "One of my crew quit to start a competing lemonade empire across the street. Betrayal.", "bad");
      }
    } else c.salary = Number(c.meta.earned) || 0;
    c.meta.earned = 0;
    const lvl = hustleLevel(Number(c.meta.rep) || 0);
    if (lvl > c.level) {
      c.level = lvl;
      count(s, "promotions");
      log(s, `📈 The streets know my name. I'm now ${an(HUSTLE_TITLES[lvl])}.`, "major");
    }
    c.level = lvl;
    c.title = HUSTLE_TITLES[lvl];
    c.performance = clamp(Number(c.meta.rep) || 0);
  },
  bars: (s) => [{ label: "Street rep", value: Number(s.player.career?.meta.rep) || 0, emoji: "🔥" }, { label: "Skill", value: Number(s.player.career?.meta.skill) || 0, emoji: "🛠️" }],
  info: (s) => [`Crew: ${Number(s.player.career?.meta.crew) || 0} hustlers`],
  order: 7,
});

registerActions([
  {
    id: "hustle-start",
    label: "Start hustling",
    emoji: "🛹",
    group: "special",
    minAge: 16,
    disabled: ({ s }) => hustleReason(s),
    run: (ctx) => {
      const { s } = ctx;
      startTrack(s, "hustle", { title: HUSTLE_TITLES[0], company: "The Streets", meta: { rep: 5, skill: 10, crew: 0, earned: 0 }, performance: 5 });
      result(ctx, { title: "Street Hustle", emoji: "🛹", tone: "major", text: "I'm my own boss now. My office is a sidewalk and my HR department is a pigeon.", effects: [{ stat: "happiness", d: [3, 8] }] });
    },
  },
  {
    id: "hustle-work",
    label: "Work the street",
    emoji: "🪙",
    group: "track:hustle",
    perYear: 4,
    when: ({ p }) => p.career?.track === "hustle",
    disabled: ({ p }) => (p.career?.track !== "hustle" ? "Hustlers only" : p.prison ? "Not from a cell" : false),
    run: (ctx) => {
      const { s, p, vars } = ctx;
      const c = p.career!;
      const h = hustleById(vars.hustle) ?? pick(s, HUSTLES);
      const spot = spotById(vars.spot) ?? pick(s, SPOTS);
      const skill = Number(c.meta.skill) || 0;
      let bonus = 0;
      if (h.id === "busk" && (p.talent === "Musical" || Number(p.flags.skillMusic) >= 50)) bonus = 0.5;
      if (h.id === "portraits" && p.talent === "Artistic") bonus = 0.5;
      if (h.id === "magic" && p.hidden.charisma >= 70) bonus = 0.3;
      c.meta.skill = clamp(skill + int(s, 2, 6));
      if (chance(s, spot.risk)) {
        const lines = [`A cop moved me along from the ${spot.name.toLowerCase()} before I made a dime.`, `Someone swiped my tip jar at the ${spot.name.toLowerCase()}. I chased them for a block, then got winded.`, `It rained at the ${spot.name.toLowerCase()}. Nobody stops for a soggy hustler.`];
        result(ctx, { title: h.name, emoji: h.emoji, tone: "bad", text: pick(s, lines), effects: [{ stat: "happiness", d: [-5, -1] }] });
        return;
      }
      const pay = Math.max(5, Math.round(h.base * spot.traffic * (0.5 + skill / 80 + bonus) * int(s, 8, 30) * countryById(p.country).wealth));
      c.meta.earned = (Number(c.meta.earned) || 0) + pay;
      c.meta.rep = clamp((Number(c.meta.rep) || 0) + int(s, 3, 8));
      const viral = chance(s, 0.04 + p.hidden.charisma / 2000);
      const text = viral
        ? `Someone filmed me ${h.name.toLowerCase()} at the ${spot.name.toLowerCase()} and it went viral. I made ${fmtMoney(pay)} and a lot of strangers think I'm their hero now.`
        : `${h.name} at the ${spot.name.toLowerCase()} earned me ${fmtMoney(pay)}. ${pick(s, ["A toddler gave me a rock. I kept it.", "A man in a suit tipped me a business card. Thanks?", "Best day yet.", "My feet hurt but my pockets don't."])}`;
      result(ctx, { title: h.name, emoji: h.emoji, tone: "good", text, effects: viral ? [{ money: pay }, { followers: [2_000, 40_000] }, { fame: [2, 6] }] : [{ money: pay }, { stat: "happiness", d: [0, 4] }] });
    },
  },
  {
    id: "hustle-hire",
    label: "Hire a crew member",
    emoji: "🧑‍🤝‍🧑",
    group: "track:hustle",
    perYear: 2,
    when: ({ p }) => p.career?.track === "hustle",
    disabled: ({ s, p }) => {
      if (p.career?.track !== "hustle") return "Hustlers only";
      if ((Number(p.career.meta.rep) || 0) < 50) return "Street rep 50+";
      if ((Number(p.career.meta.crew) || 0) >= 10) return "Crew maxed (10)";
      if (p.money < scaled(s, 2_000)) return `Need ${fmtMoney(scaled(s, 2_000))}`;
      return false;
    },
    run: (ctx) => {
      const { s, p } = ctx;
      const c = p.career!;
      c.meta.crew = (Number(c.meta.crew) || 0) + 1;
      result(ctx, { title: "New hire", emoji: "🧑‍🤝‍🧑", tone: "good", text: `I hired a new crew member. We have matching fanny packs. Crew size: ${c.meta.crew}.`, effects: [{ money: -scaled(s, 2_000) }] });
    },
  },
]);

// ---------------------------------------------------------------------------
// Misc helpers for UI
// ---------------------------------------------------------------------------

export function careerLabel(p: Player): string {
  const c = p.career;
  if (!c) {
    if (p.retired) return "Retired";
    if (p.prison) return "Incarcerated";
    const st = p.education.stage;
    if (st === "university" || st === "grad") return "Full-time student";
    if (st === "preschool" || st === "elementary" || st === "middle" || st === "high") return "Student";
    if (p.age < 5) return "Professional baby";
    return "Unemployed";
  }
  return `${c.title}${c.company ? ` · ${c.company}` : ""}`;
}

/** Simple random team name generator (used by fame.ts athletes). */
export function randomCity(s: GameState): string {
  return pick(s, pick(s, COUNTRIES).cities);
}

export { counter };
