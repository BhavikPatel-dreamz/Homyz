export type SafetyCategory = "considerations" | "devices" | "propertyInfo";

export type SafetyStatus =
  | "installed"
  | "not_installed"
  | "not_reported"
  | "present"
  | "absent"
  | "warning"
  | "ok"
  | "info";

export interface GuestSafetyItem {
  id: string;
  key: string;
  category: SafetyCategory;
  title: string;
  description: string;
  details: string | null;
  status: SafetyStatus;
  statusLabel: string;
}

export interface GuestSafetySummary {
  considerations: GuestSafetyItem[];
  devices: GuestSafetyItem[];
  propertyInfo: GuestSafetyItem[];
  previewLines: string[];
  hasAnyConfiguredItem: boolean;
}

export interface GuestSafetySource {
  safetyDisclosures?: string[] | null;
  safetyEquipment?: string[] | null;
  safetyHazards?: string[] | null;
  amenities?: string[] | null;
  childrenAllowed?: boolean | null;
  infantsAllowed?: boolean | null;
  stairsRequired?: boolean | null;
  elevatorAvailable?: boolean | null;
  parkingAvailable?: boolean | null;
  parkingType?: string | null;
  parkingSpaces?: number | null;
  parkingReservation?: boolean | null;
}

interface ParsedEntry {
  key: string;
  status: "YES" | "NO" | null;
  details: string | null;
  raw: string;
}

function parseEntry(entry: string): ParsedEntry | null {
  if (typeof entry !== "string") return null;
  const trimmed = entry.trim();
  if (!trimmed) return null;

  const structured = trimmed.match(/^([A-Z0-9_]+):(YES|NO)(?::([\s\S]*))?$/i);
  if (structured) {
    const key = structured[1].toUpperCase();
    const status = structured[2].toUpperCase() as "YES" | "NO";
    const details = structured[3]?.trim() || null;
    return { key, status, details, raw: trimmed };
  }

  const colonIndex = trimmed.indexOf(":");
  if (colonIndex > 0) {
    const key = trimmed.slice(0, colonIndex).trim().toUpperCase().replace(/\s+/g, "_");
    const rest = trimmed.slice(colonIndex + 1).trim();
    return { key, status: null, details: rest || null, raw: trimmed };
  }

  return {
    key: trimmed.toUpperCase().replace(/[\s-]+/g, "_"),
    status: null,
    details: null,
    raw: trimmed,
  };
}

function humanizeSafetyKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const LEGACY_EQUIPMENT_DESCRIPTIONS: Record<string, string> = {
  FIRST_AID_KIT: "A first aid kit is available on the property.",
  FIRST_AID: "A first aid kit is available on the property.",
  FIRE_EXTINGUISHER: "A fire extinguisher is available on the property.",
  FIRE_BLANKET: "A fire blanket is available on the property.",
};

const CONSIDERATION_DEFINITIONS: Array<{
  key: string;
  title: string;
  description: string;
  legacyRegex?: RegExp;
}> = [
  {
    key: "POOL_NO_GATE",
    title: "Pool or hot tub doesn't have a gate or lock",
    description: "Guests have access to an unsecured swimming pool or hot tub.",
    legacyRegex: /\bpool\b/i,
  },
  {
    key: "NEARBY_WATER",
    title: "Nearby water, like a lake or river",
    description: "Guests may have unrestricted access to a nearby lake, river, ocean, or other body of water.",
    legacyRegex: /\b(water|lake|river|ocean|pond)\b/i,
  },
  {
    key: "CLIMBING_PLAY_STRUCTURE",
    title: "Climbing or play structure(s) on the property",
    description: "Guests have access to climbing or play equipment on the property.",
    legacyRegex: /\b(climbing|play structure)\b/i,
  },
  {
    key: "HEIGHTS_WITHOUT_RAILS",
    title: "Elevated areas without rails or protection",
    description: "Guests have access to an elevated area without railings or protective barriers.",
    legacyRegex: /\b(height|rail)\b/i,
  },
  {
    key: "DANGEROUS_ANIMALS",
    title: "Potentially dangerous animal(s) on the property",
    description: "Animals that may pose a safety risk live on or near the property.",
    legacyRegex: /\banimal\b/i,
  },
  {
    key: "SPECIAL_CONSIDERATIONS",
    title: "Other safety or regulatory notes",
    description: "Additional property safety or local regulatory information provided by the host.",
    legacyRegex: /\bspecial\b/i,
  },
];

const PROPERTY_INFO_DEFINITIONS: Array<{
  key: string;
  title: string;
  description: string;
}> = [
  {
    key: "POTENTIAL_FOR_NOISE",
    title: "Potential for noise during stays",
    description: "Guests may hear ambient noise from traffic, construction, or nearby activity.",
  },
  {
    key: "PETS_LIVE_ON_PROPERTY",
    title: "Pet(s) live at the property",
    description: "Guests may encounter pets that live at the home or on the grounds.",
  },
  {
    key: "SHARED_SPACES",
    title: "Property has shared spaces",
    description: "Some areas of the property may be shared with the host or other guests.",
  },
  {
    key: "LIMITED_AMENITIES",
    title: "Limited essential amenities",
    description: "Certain standard household amenities may be unavailable or limited.",
  },
  {
    key: "WEAPONS",
    title: "Weapon(s) on the property",
    description: "The host disclosed a secured weapon stored on the property.",
  },
];

export function buildGuestSafetySummary(source: GuestSafetySource): GuestSafetySummary {
  const disclosuresRaw = Array.isArray(source.safetyDisclosures) ? source.safetyDisclosures : [];
  const hazardsRaw = Array.isArray(source.safetyHazards) ? source.safetyHazards : [];
  const equipmentRaw = Array.isArray(source.safetyEquipment) ? source.safetyEquipment : [];
  const amenitiesNormalized = new Set(
    (Array.isArray(source.amenities) ? source.amenities : [])
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().toUpperCase().replace(/[\s-]+/g, "_")),
  );

  const disclosureMap = new Map<string, ParsedEntry>();
  const extraDisclosures: ParsedEntry[] = [];
  for (const raw of disclosuresRaw) {
    const parsed = parseEntry(raw);
    if (!parsed) continue;
    disclosureMap.set(parsed.key, parsed);
    extraDisclosures.push(parsed);
  }

  const hazardMap = new Map<string, ParsedEntry>();
  const parsedHazards: ParsedEntry[] = [];
  for (const raw of hazardsRaw) {
    const parsed = parseEntry(raw);
    if (!parsed) continue;
    hazardMap.set(parsed.key, parsed);
    parsedHazards.push(parsed);
  }

  const equipmentKeys = new Set<string>();
  const smokeDetailsFromEquipment: string[] = [];
  const extraEquipment: ParsedEntry[] = [];

  for (const raw of equipmentRaw) {
    const parsed = parseEntry(raw);
    if (!parsed) continue;
    if (parsed.key === "SMOKE_ALARM_DETAILS") {
      if (parsed.details) smokeDetailsFromEquipment.push(parsed.details);
      continue;
    }
    if (parsed.status === "NO") continue;
    equipmentKeys.add(parsed.key);
    extraEquipment.push(parsed);
  }

  const knownKeys = new Set<string>([
    "CHILDREN_UNSUITABLE",
    "INFANTS_UNSUITABLE",
    "CARBON_MONOXIDE_ALARM",
    "CO_ALARM",
    "CARBON_MONOXIDE_DETECTOR",
    "CO_DETECTOR",
    "SMOKE_ALARM",
    "SMOKE_DETECTOR",
    "SECURITY_CAMERA",
    "EXTERIOR_SECURITY_CAMERAS",
    "NOISE_MONITOR",
    "NOISE_DECIBEL_MONITORS",
    "MUST_CLIMB_STAIRS",
    "NO_PARKING_ON_PROPERTY",
    ...CONSIDERATION_DEFINITIONS.map((def) => def.key),
    ...PROPERTY_INFO_DEFINITIONS.map((def) => def.key),
  ]);

  // ── 1. Safety considerations ───────────────────────────────────────────────
  const considerations: GuestSafetyItem[] = [];

  const childrenEntry = hazardMap.get("CHILDREN_UNSUITABLE") || disclosureMap.get("CHILDREN_UNSUITABLE");
  const childrenLegacy = parsedHazards.find((entry) => /\bchildren\b/i.test(entry.raw) && entry.key !== "CHILDREN_UNSUITABLE");
  if (childrenEntry?.status === "YES" || childrenLegacy?.status === "YES" || (childrenEntry === undefined && source.childrenAllowed === false)) {
    considerations.push({
      id: "consider-children",
      key: "CHILDREN_UNSUITABLE",
      category: "considerations",
      title: "Not suitable for children (2–12 years)",
      description: "The host indicated this property may not be suitable for children ages 2–12.",
      details: childrenEntry?.details || null,
      status: "warning",
      statusLabel: "Safety notice",
    });
  } else if (childrenEntry?.status === "NO" || source.childrenAllowed === true) {
    considerations.push({
      id: "consider-children",
      key: "CHILDREN_UNSUITABLE",
      category: "considerations",
      title: "Suitable for children (2–12 years)",
      description: "The host indicated this property is suitable for children ages 2–12.",
      details: null,
      status: "ok",
      statusLabel: "Suitable",
    });
  }

  const infantsEntry = hazardMap.get("INFANTS_UNSUITABLE") || disclosureMap.get("INFANTS_UNSUITABLE");
  const infantsLegacy = parsedHazards.find((entry) => /\binfants?\b/i.test(entry.raw) && entry.key !== "INFANTS_UNSUITABLE");
  if (infantsEntry?.status === "YES" || infantsLegacy?.status === "YES" || (infantsEntry === undefined && source.infantsAllowed === false)) {
    considerations.push({
      id: "consider-infants",
      key: "INFANTS_UNSUITABLE",
      category: "considerations",
      title: "Not suitable for infants (under 2 years)",
      description: "The host indicated this property may not be suitable for infants under 2 years.",
      details: infantsEntry?.details || null,
      status: "warning",
      statusLabel: "Safety notice",
    });
  } else if (infantsEntry?.status === "NO" || source.infantsAllowed === true) {
    considerations.push({
      id: "consider-infants",
      key: "INFANTS_UNSUITABLE",
      category: "considerations",
      title: "Suitable for infants (under 2 years)",
      description: "The host indicated this property is suitable for infants under 2 years.",
      details: null,
      status: "ok",
      statusLabel: "Suitable",
    });
  }

  for (const def of CONSIDERATION_DEFINITIONS) {
    const exactEntry = hazardMap.get(def.key) || disclosureMap.get(def.key);
    const legacyEntry = !exactEntry && def.legacyRegex
      ? parsedHazards.find((entry) => def.legacyRegex!.test(entry.raw) && !knownKeys.has(entry.key))
      : undefined;
    const matched = exactEntry ?? legacyEntry;
    if (!matched) continue;
    if (matched.status === "NO") continue;

    considerations.push({
      id: `consider-${def.key.toLowerCase()}`,
      key: def.key,
      category: "considerations",
      title: def.title,
      description: def.description,
      details: matched.details,
      status: def.key === "SPECIAL_CONSIDERATIONS" ? "info" : "warning",
      statusLabel: def.key === "SPECIAL_CONSIDERATIONS" ? "Host note" : "Reported",
    });
    if (legacyEntry) knownKeys.add(legacyEntry.key);
  }

  for (const extraHazard of parsedHazards) {
    if (knownKeys.has(extraHazard.key)) continue;
    if (extraHazard.status === "NO") continue;
    knownKeys.add(extraHazard.key);
    considerations.push({
      id: `consider-extra-${extraHazard.key.toLowerCase()}`,
      key: extraHazard.key,
      category: "considerations",
      title: humanizeSafetyKey(extraHazard.key),
      description: "Safety consideration reported by the host.",
      details: extraHazard.details,
      status: "info",
      statusLabel: "Reported",
    });
  }

  // ── 2. Safety devices ──────────────────────────────────────────────────────
  const devices: GuestSafetyItem[] = [];

  const coDisclosure = disclosureMap.get("CARBON_MONOXIDE_ALARM") || disclosureMap.get("CO_ALARM");
  const coExplicitYes =
    coDisclosure?.status === "YES" ||
    equipmentKeys.has("CARBON_MONOXIDE_ALARM") ||
    equipmentKeys.has("CARBON_MONOXIDE_DETECTOR") ||
    equipmentKeys.has("CO_ALARM") ||
    equipmentKeys.has("CO_DETECTOR") ||
    amenitiesNormalized.has("CARBON_MONOXIDE_ALARM");
  const coExplicitNo = coDisclosure?.status === "NO" && !coExplicitYes;

  if (coExplicitYes) {
    devices.push({
      id: "device-co-alarm",
      key: "CARBON_MONOXIDE_ALARM",
      category: "devices",
      title: "Carbon monoxide alarm installed",
      description: "The host confirmed a working carbon monoxide alarm is installed.",
      details: coDisclosure?.details || null,
      status: "installed",
      statusLabel: "Installed",
    });
  } else if (coExplicitNo) {
    devices.push({
      id: "device-co-alarm",
      key: "CARBON_MONOXIDE_ALARM",
      category: "devices",
      title: "No carbon monoxide alarm",
      description: "The host indicated there is no carbon monoxide alarm at this property.",
      details: null,
      status: "not_installed",
      statusLabel: "Not installed",
    });
  } else {
    devices.push({
      id: "device-co-alarm",
      key: "CARBON_MONOXIDE_ALARM",
      category: "devices",
      title: "Carbon monoxide alarm not reported",
      description: "The host hasn't reported whether a carbon monoxide alarm is installed.",
      details: null,
      status: "not_reported",
      statusLabel: "Not reported",
    });
  }

  const smokeDisclosure = disclosureMap.get("SMOKE_ALARM") || disclosureMap.get("SMOKE_DETECTOR");
  const smokeExplicitYes =
    smokeDisclosure?.status === "YES" ||
    equipmentKeys.has("SMOKE_ALARM") ||
    equipmentKeys.has("SMOKE_DETECTOR") ||
    amenitiesNormalized.has("SMOKE_ALARM");
  const smokeExplicitNo = smokeDisclosure?.status === "NO" && !smokeExplicitYes;

  if (smokeExplicitYes) {
    const smokeDetail = smokeDisclosure?.details || smokeDetailsFromEquipment[0] || null;
    devices.push({
      id: "device-smoke-alarm",
      key: "SMOKE_ALARM",
      category: "devices",
      title: "Smoke alarm installed",
      description: "The host confirmed a working smoke alarm is installed.",
      details: smokeDetail,
      status: "installed",
      statusLabel: "Installed",
    });
  } else if (smokeExplicitNo) {
    devices.push({
      id: "device-smoke-alarm",
      key: "SMOKE_ALARM",
      category: "devices",
      title: "No smoke alarm",
      description: "The host indicated there is no smoke alarm at this property.",
      details: null,
      status: "not_installed",
      statusLabel: "Not installed",
    });
  } else {
    devices.push({
      id: "device-smoke-alarm",
      key: "SMOKE_ALARM",
      category: "devices",
      title: "Smoke alarm not reported",
      description: "The host hasn't reported whether a smoke alarm is installed.",
      details: null,
      status: "not_reported",
      statusLabel: "Not reported",
    });
  }

  const cameraDisclosure = disclosureMap.get("SECURITY_CAMERA") || disclosureMap.get("EXTERIOR_SECURITY_CAMERAS");
  if (cameraDisclosure?.status === "YES" || disclosureMap.has("EXTERIOR_SECURITY_CAMERAS") || equipmentKeys.has("SECURITY_CAMERA")) {
    devices.push({
      id: "device-security-camera",
      key: "SECURITY_CAMERA",
      category: "devices",
      title: "Exterior security camera present",
      description: "Exterior cameras record or monitor outdoor areas only.",
      details: cameraDisclosure?.details || null,
      status: "present",
      statusLabel: "Disclosed",
    });
  } else if (cameraDisclosure?.status === "NO") {
    devices.push({
      id: "device-security-camera",
      key: "SECURITY_CAMERA",
      category: "devices",
      title: "No exterior security cameras",
      description: "The host confirmed there are no security cameras on the property.",
      details: null,
      status: "absent",
      statusLabel: "None",
    });
  }

  const noiseDisclosure = disclosureMap.get("NOISE_MONITOR") || disclosureMap.get("NOISE_DECIBEL_MONITORS");
  if (noiseDisclosure?.status === "YES" || disclosureMap.has("NOISE_DECIBEL_MONITORS") || equipmentKeys.has("NOISE_MONITOR")) {
    devices.push({
      id: "device-noise-monitor",
      key: "NOISE_MONITOR",
      category: "devices",
      title: "Noise decibel monitor present",
      description: "Sound-level monitors measure decibels without recording conversations.",
      details: noiseDisclosure?.details || null,
      status: "present",
      statusLabel: "Disclosed",
    });
  } else if (noiseDisclosure?.status === "NO") {
    devices.push({
      id: "device-noise-monitor",
      key: "NOISE_MONITOR",
      category: "devices",
      title: "No noise decibel monitor",
      description: "The host confirmed there are no noise monitors on the property.",
      details: null,
      status: "absent",
      statusLabel: "None",
    });
  }

  const seenAdditionalEquipment = new Set<string>();
  for (const eq of extraEquipment) {
    if (knownKeys.has(eq.key) || seenAdditionalEquipment.has(eq.key)) continue;
    seenAdditionalEquipment.add(eq.key);
    devices.push({
      id: `device-eq-${eq.key.toLowerCase()}`,
      key: eq.key,
      category: "devices",
      title: humanizeSafetyKey(eq.key),
      description: LEGACY_EQUIPMENT_DESCRIPTIONS[eq.key] || "Safety equipment provided by the host.",
      details: eq.details,
      status: "installed",
      statusLabel: "Available",
    });
  }

  // ── 3. Property information ────────────────────────────────────────────────
  const propertyInfo: GuestSafetyItem[] = [];

  const stairsDisclosure = disclosureMap.get("MUST_CLIMB_STAIRS") || hazardMap.get("MUST_CLIMB_STAIRS");
  if (stairsDisclosure?.status === "YES" || (stairsDisclosure === undefined && source.stairsRequired === true)) {
    propertyInfo.push({
      id: "prop-stairs",
      key: "MUST_CLIMB_STAIRS",
      category: "propertyInfo",
      title: "Guests must climb stairs",
      description: "Guests should expect to walk up and down stairs to access parts of the space.",
      details: stairsDisclosure?.details || (source.elevatorAvailable === false ? "No elevator access on property." : null),
      status: "info",
      statusLabel: "Property info",
    });
  } else if (stairsDisclosure?.status === "NO" || (stairsDisclosure === undefined && source.stairsRequired === false)) {
    propertyInfo.push({
      id: "prop-stairs",
      key: "MUST_CLIMB_STAIRS",
      category: "propertyInfo",
      title: "No stairs required",
      description: "Step-free access without required stairs.",
      details: null,
      status: "ok",
      statusLabel: "Confirmed",
    });
  }

  const noParkingDisclosure = disclosureMap.get("NO_PARKING_ON_PROPERTY");
  if (noParkingDisclosure?.status === "YES" || (noParkingDisclosure === undefined && source.parkingAvailable === false)) {
    propertyInfo.push({
      id: "prop-parking",
      key: "NO_PARKING_ON_PROPERTY",
      category: "propertyInfo",
      title: "No dedicated parking on property",
      description: "On-site guest parking is not provided at this property.",
      details: noParkingDisclosure?.details || null,
      status: "warning",
      statusLabel: "Parking limitation",
    });
  } else if (source.parkingAvailable === true || noParkingDisclosure?.status === "NO") {
    const parkingDetails: string[] = [];
    if (source.parkingType) parkingDetails.push(humanizeSafetyKey(source.parkingType));
    if (typeof source.parkingSpaces === "number" && source.parkingSpaces > 0) {
      parkingDetails.push(`${source.parkingSpaces} ${source.parkingSpaces === 1 ? "space" : "spaces"}`);
    }
    if (source.parkingReservation === true) {
      parkingDetails.push("reservation required");
    }
    propertyInfo.push({
      id: "prop-parking",
      key: "PARKING_INFO",
      category: "propertyInfo",
      title: "Parking available on property",
      description: parkingDetails.length > 0
        ? `Parking details: ${parkingDetails.join(" · ")}.`
        : "On-site parking is available for guests.",
      details: null,
      status: "ok",
      statusLabel: "Available",
    });
  }

  for (const def of PROPERTY_INFO_DEFINITIONS) {
    const entry = disclosureMap.get(def.key) || hazardMap.get(def.key);
    if (!entry || entry.status === "NO") continue;
    propertyInfo.push({
      id: `prop-${def.key.toLowerCase()}`,
      key: def.key,
      category: "propertyInfo",
      title: def.title,
      description: def.description,
      details: entry.details,
      status: def.key === "WEAPONS" ? "warning" : "info",
      statusLabel: "Disclosed",
    });
  }

  for (const extraDisc of extraDisclosures) {
    if (knownKeys.has(extraDisc.key)) continue;
    if (extraDisc.status === "NO") continue;
    knownKeys.add(extraDisc.key);
    propertyInfo.push({
      id: `prop-extra-${extraDisc.key.toLowerCase()}`,
      key: extraDisc.key,
      category: "propertyInfo",
      title: humanizeSafetyKey(extraDisc.key),
      description: "Additional property disclosure provided by the host.",
      details: extraDisc.details,
      status: "info",
      statusLabel: "Disclosed",
    });
  }

  // ── Main section concise preview ───────────────────────────────────────────
  const previewCandidates: string[] = [];
  for (const item of considerations) {
    if (item.status === "warning" || item.status === "info") {
      previewCandidates.push(item.title);
    }
  }
  for (const item of devices) {
    if (item.key === "CARBON_MONOXIDE_ALARM" || item.key === "SMOKE_ALARM" || item.status === "present") {
      previewCandidates.push(item.title);
    }
  }
  for (const item of propertyInfo) {
    if (item.status === "warning" || item.status === "info") {
      previewCandidates.push(item.title);
    }
  }

  const previewLines = previewCandidates.slice(0, 3);
  const hasAnyConfiguredItem =
    considerations.length > 0 ||
    propertyInfo.length > 0 ||
    devices.some((item) => item.status !== "not_reported");

  return {
    considerations,
    devices,
    propertyInfo,
    previewLines,
    hasAnyConfiguredItem,
  };
}

