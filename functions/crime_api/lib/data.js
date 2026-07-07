"use strict";

/**
 * Deterministic synthetic crime dataset for the KSP / SCRB Crime Intelligence platform.
 *
 * NOTE: This is fully synthetic demonstration data. It is designed to look and
 * behave like a real SCRB extract (FIRs, IPC sections, geo-coordinates, accused
 * networks) so investigators can exercise every feature of the platform without
 * touching sensitive production records. Swap `getCrimes()` for a Catalyst Data
 * Store / ZCQL query to go live.
 */

// --- Seeded pseudo-random generator so the dataset (and therefore trends,
// hotspots and predictions) is identical on every load / deploy. -------------
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const DISTRICTS = [
  { name: "Bengaluru City", lat: 12.9716, lng: 77.5946, weight: 9 },
  { name: "Mysuru", lat: 12.2958, lng: 76.6394, weight: 5 },
  { name: "Mangaluru", lat: 12.9141, lng: 74.856, weight: 4 },
  { name: "Hubballi-Dharwad", lat: 15.3647, lng: 75.124, weight: 4 },
  { name: "Belagavi", lat: 15.8497, lng: 74.4977, weight: 3 },
  { name: "Kalaburagi", lat: 17.3297, lng: 76.8343, weight: 3 },
  { name: "Ballari", lat: 15.1394, lng: 76.9214, weight: 2 },
  { name: "Tumakuru", lat: 13.3379, lng: 77.101, weight: 2 },
  { name: "Shivamogga", lat: 13.9299, lng: 75.5681, weight: 2 },
  { name: "Vijayapura", lat: 16.8302, lng: 75.71, weight: 2 }
];

const STATIONS_BY_DISTRICT = {
  "Bengaluru City": ["Jayanagar PS", "Whitefield PS", "Koramangala PS", "Peenya PS", "Yeshwanthpur PS", "Cubbon Park PS"],
  Mysuru: ["Devaraja PS", "Nazarbad PS", "Vijayanagar PS"],
  Mangaluru: ["Barke PS", "Pandeshwar PS", "Ullal PS"],
  "Hubballi-Dharwad": ["Vidyanagar PS", "Gokul Road PS", "Keshwapur PS"],
  Belagavi: ["Camp PS", "Market PS", "Tilakwadi PS"],
  Kalaburagi: ["Brahmapur PS", "Station Bazar PS"],
  Ballari: ["Cowl Bazar PS", "Gandhinagar PS"],
  Tumakuru: ["Kyathsandra PS", "Town PS"],
  Shivamogga: ["Kote PS", "Doddapet PS"],
  Vijayapura: ["Gandhi Chowk PS", "Adarsh Nagar PS"]
};

const CRIME_TYPES = [
  { type: "Theft", ipc: "IPC 379", weight: 22, weapons: ["None", "Screwdriver"], mo: ["Two-wheeler lift", "House break-in", "Snatching"] },
  { type: "Burglary", ipc: "IPC 457", weight: 12, weapons: ["Crowbar", "None"], mo: ["Night house break", "Lock breaking"] },
  { type: "Robbery", ipc: "IPC 392", weight: 9, weapons: ["Knife", "Country pistol"], mo: ["Highway waylay", "Chain snatching"] },
  { type: "Assault", ipc: "IPC 324", weight: 11, weapons: ["Knife", "Blunt object", "None"], mo: ["Group clash", "Personal enmity"] },
  { type: "Cybercrime", ipc: "IT Act 66C", weight: 14, weapons: ["None"], mo: ["OTP fraud", "Investment scam", "Job fraud"] },
  { type: "Narcotics", ipc: "NDPS 20", weight: 8, weapons: ["None"], mo: ["Peddling", "Transport"] },
  { type: "Murder", ipc: "IPC 302", weight: 3, weapons: ["Knife", "Firearm", "Blunt object"], mo: ["Gang rivalry", "Personal enmity", "Property dispute"] },
  { type: "Chain Snatching", ipc: "IPC 379", weight: 7, weapons: ["None"], mo: ["Two-rider snatch"] },
  { type: "Vehicle Theft", ipc: "IPC 379", weight: 9, weapons: ["Master key"], mo: ["Parking lot lift", "Duplicate key"] },
  { type: "Extortion", ipc: "IPC 384", weight: 5, weapons: ["None", "Firearm"], mo: ["Protection money", "Threat calls"] }
];

const STATUSES = ["Under Investigation", "Chargesheet Filed", "Solved", "Cold Case"];
const GANGS = ["Silent Rider Gang", "KR Market Ring", "Northside Crew", "Cyber Cell-7", "Highway Hawks", "None", "None", "None"];
const FIRST = ["Ramesh", "Suresh", "Imran", "Vijay", "Manjunath", "Prakash", "Anil", "Sadiq", "Ravi", "Ganesh", "Basava", "Naveen", "Firoz", "Kiran", "Shankar", "Lokesh"];
const LAST = ["Gowda", "Reddy", "Shetty", "Khan", "Naik", "Patil", "Rao", "Kumar", "Hegde", "Sharma", "Desai", "Yadav"];

function weightedPick(rng, arr) {
  const total = arr.reduce((a, b) => a + b.weight, 0);
  let r = rng() * total;
  for (const item of arr) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return arr[arr.length - 1];
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

let CACHE = null;

function build() {
  const rng = makeRng(20260707);
  const persons = [];
  const nPersons = 120;
  for (let i = 0; i < nPersons; i++) {
    const d = weightedPick(rng, DISTRICTS);
    persons.push({
      id: "P" + String(1000 + i),
      name: pick(rng, FIRST) + " " + pick(rng, LAST),
      alias: rng() > 0.6 ? pick(rng, ["Anna", "Bullet", "Chotu", "Tiger", "Silent", "Doctor", "Chetta"]) : null,
      age: 18 + Math.floor(rng() * 42),
      gender: rng() > 0.12 ? "Male" : "Female",
      district: d.name,
      gang: pick(rng, GANGS),
      associates: [],
      cases: []
    });
  }
  // Build associate links, biased within the same gang / district.
  for (const p of persons) {
    const nLinks = Math.floor(rng() * 4);
    for (let k = 0; k < nLinks; k++) {
      const cand = persons[Math.floor(rng() * persons.length)];
      if (cand.id === p.id) continue;
      const affinity = (cand.gang !== "None" && cand.gang === p.gang ? 0.9 : 0) + (cand.district === p.district ? 0.4 : 0);
      if (rng() < 0.25 + affinity) {
        if (!p.associates.includes(cand.id)) p.associates.push(cand.id);
        if (!cand.associates.includes(p.id)) cand.associates.push(p.id);
      }
    }
  }

  const crimes = [];
  const nCrimes = 520;
  const startYear = 2023;
  for (let i = 0; i < nCrimes; i++) {
    const d = weightedPick(rng, DISTRICTS);
    const ct = weightedPick(rng, CRIME_TYPES);
    const station = pick(rng, STATIONS_BY_DISTRICT[d.name]);
    // Date across ~3 years, with a rising cyber trend and seasonal festival spike.
    const yearOffset = Math.floor(rng() * 3);
    const year = startYear + yearOffset;
    let month = Math.floor(rng() * 12);
    // Festival/season spike Oct-Dec
    if (rng() > 0.6) month = 9 + Math.floor(rng() * 3);
    const day = 1 + Math.floor(rng() * 28);
    const hour = Math.floor(rng() * 24);
    // Cyber grows over years
    const isCyberBoost = ct.type === "Cybercrime" && rng() < yearOffset * 0.25;

    // Assign accused (0-3 persons, biased to same district).
    const districtPersons = persons.filter((p) => p.district === d.name);
    const nAcc = Math.random === undefined ? 0 : Math.floor(rng() * 3);
    const accused = [];
    for (let a = 0; a < nAcc; a++) {
      const pool = rng() < 0.7 && districtPersons.length ? districtPersons : persons;
      const person = pick(rng, pool);
      if (!accused.includes(person.id)) accused.push(person.id);
    }

    const jitter = () => (rng() - 0.5) * 0.18;
    const rec = {
      id: "C" + String(10000 + i),
      fir_no: `${Math.floor(rng() * 300)}/${year}`,
      district: d.name,
      station,
      crime_type: ct.type,
      ipc_sections: ct.ipc,
      date: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      year,
      month: month + 1,
      hour,
      lat: +(d.lat + jitter()).toFixed(4),
      lng: +(d.lng + jitter()).toFixed(4),
      status: isCyberBoost ? "Under Investigation" : pick(rng, STATUSES),
      weapon: pick(rng, ct.weapons),
      modus_operandi: pick(rng, ct.mo),
      victim_gender: rng() > 0.5 ? "Male" : "Female",
      victim_age_group: pick(rng, ["<18", "18-30", "31-45", "46-60", "60+"]),
      value_inr: ct.type === "Cybercrime" || ct.type === "Theft" || ct.type === "Robbery" || ct.type === "Vehicle Theft" ? Math.floor(rng() * 480000) + 2000 : 0,
      accused
    };
    for (const pid of accused) {
      const person = persons.find((p) => p.id === pid);
      if (person) person.cases.push(rec.id);
    }
    crimes.push(rec);
  }

  CACHE = { crimes, persons };
  return CACHE;
}

function getData() {
  if (!CACHE) build();
  return CACHE;
}

module.exports = {
  getData,
  DISTRICTS,
  CRIME_TYPES,
  STATUSES
};
