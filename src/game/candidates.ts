export interface CandidateFeatures {
  skinTone: string;
  hairStyle: "short" | "wavy" | "bald" | "buzz" | "long" | "parted";
  hairColor: string;
  eyeColor: string;
  mouth: "neutral" | "smile" | "tense";
  glasses: boolean;
  facialHair: boolean;
  hasMole: boolean;
  clothingColor: string;
  tieColor: string;
}

export interface CandidateSpeech {
  textEn: string;
  textRu: string;
  saysAgeFirst: boolean;
}

export interface PhotoDiscrepancy {
  alteredEyeColor?: string;
  alteredMouth?: "creepy" | "empty";
  alteredHairColor?: string;
  alteredGlasses?: boolean;
  demonicEyes?: boolean;
}

export interface CandidateData {
  id: number;
  name: string;
  age: number;
  speech: CandidateSpeech;
  features: CandidateFeatures;
  // Anomaly cues
  hasAgeFirst: boolean;
  hasHeadTwitch: boolean;
  hasPhotoGlitch: boolean;
  hasFaceMismatch: boolean;
  photoDiscrepancy?: PhotoDiscrepancy;
  isSick: boolean;
  anomalyReasonEn: string;
  anomalyReasonRu: string;
}

const MALE_NAMES = [
  "Алексей", "Дмитрий", "Сергей", "Максим", "Иван", "Михаил", "Артём", "Николай", "Павел", "Кирилл",
  "Alex", "David", "Marcus", "Julian", "Victor", "Lucas", "Adrian", "Gabriel", "Felix", "Ethan"
];

const FEMALE_NAMES = [
  "Анна", "Елена", "Мария", "Ольга", "Ирина", "Татьяна", "Наталья", "София", "Екатерина", "Дарья",
  "Elena", "Sarah", "Claire", "Mia", "Nora", "Iris", "Eva", "Chloe", "Emma", "Vera"
];

const SKIN_TONES = ["#fcd7b2", "#f5c596", "#e8b07d", "#d19a6a", "#a9714b", "#ffe0bd"];
const HAIR_COLORS = ["#1b1612", "#382414", "#6e3f19", "#9c683b", "#d6a86c", "#7e7874"];
const EYE_COLORS = ["#2b180d", "#2d527c", "#2d6945", "#515357"];
const CLOTHING_COLORS = ["#1f2b38", "#2a342b", "#36262b", "#2c2a38", "#1c1c1e", "#3a342a"];
const TIE_COLORS = ["#8f2d2d", "#2d5e8f", "#8f682d", "#2d8f63", "#4e3575"];

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function generateCandidate(id: number, forceHealthy = false): CandidateData {
  const isFemale = Math.random() < 0.45;
  const name = isFemale ? pick(FEMALE_NAMES) : pick(MALE_NAMES);
  const age = randInt(21, 58);

  const features: CandidateFeatures = {
    skinTone: pick(SKIN_TONES),
    hairStyle: pick(["short", "wavy", "bald", "buzz", "long", "parted"]),
    hairColor: pick(HAIR_COLORS),
    eyeColor: pick(EYE_COLORS),
    mouth: pick(["neutral", "smile", "tense"]),
    glasses: Math.random() < 0.35,
    facialHair: !isFemale && Math.random() < 0.4,
    hasMole: Math.random() < 0.25,
    clothingColor: pick(CLOTHING_COLORS),
    tieColor: pick(TIE_COLORS),
  };

  // 50% chance of healthy candidate vs infected candidate
  const shouldBeSick = !forceHealthy && Math.random() < 0.52;

  let hasAgeFirst = false;
  let hasHeadTwitch = false;
  let hasPhotoGlitch = false;
  let hasFaceMismatch = false;
  let photoDiscrepancy: PhotoDiscrepancy | undefined;
  let anomalyReasonEn = "";
  let anomalyReasonRu = "";

  if (shouldBeSick) {
    // Pick 1 to 2 random anomalies from the 4 rules
    const possible = ["ageFirst", "headTwitch", "photoGlitch", "faceMismatch"];
    const chosen = [pick(possible)];
    if (Math.random() < 0.3) {
      const second = pick(possible.filter((p) => p !== chosen[0]));
      chosen.push(second);
    }

    if (chosen.includes("ageFirst")) {
      hasAgeFirst = true;
      anomalyReasonEn = "Stated age before name";
      anomalyReasonRu = "Назвал(а) возраст раньше имени";
    }
    if (chosen.includes("headTwitch")) {
      hasHeadTwitch = true;
      if (!anomalyReasonEn) {
        anomalyReasonEn = "Unnatural head twitch";
        anomalyReasonRu = "Неестественный рывок головы";
      }
    }
    if (chosen.includes("photoGlitch")) {
      hasPhotoGlitch = true;
      if (!anomalyReasonEn) {
        anomalyReasonEn = "Photo has digital distortions";
        anomalyReasonRu = "Искажения и помехи на фотографии";
      }
    }
    if (chosen.includes("faceMismatch")) {
      hasFaceMismatch = true;
      const mismatchType = pick(["eyes", "mouth", "hair", "glasses"]);
      photoDiscrepancy = {};
      if (mismatchType === "eyes") {
        photoDiscrepancy.demonicEyes = true;
      } else if (mismatchType === "mouth") {
        photoDiscrepancy.alteredMouth = "creepy";
      } else if (mismatchType === "hair") {
        photoDiscrepancy.alteredHairColor = features.hairColor === "#1b1612" ? "#ffffff" : "#1b1612";
      } else {
        photoDiscrepancy.alteredGlasses = !features.glasses;
      }
      if (!anomalyReasonEn) {
        anomalyReasonEn = "Facial features on photo mismatch real face";
        anomalyReasonRu = "Лицо на фото отличается от реального";
      }
    }
  }

  // Generate speech dialogue
  let speechTextEn = "";
  let speechTextRu = "";

  if (hasAgeFirst) {
    // Sick: says age first!
    const greetingsEn = [
      `I am ${age} years old. My name is ${name}.`,
      `Age: ${age}. You can call me ${name}.`,
      `${age} years old. Candidate: ${name}.`,
    ];
    const greetingsRu = [
      `Мне ${age} лет. Зовут ${name}.`,
      `Возраст: ${age}. Моё имя — ${name}.`,
      `${age} года. Я ${name}, соискатель.`,
    ];
    const idx = randInt(0, greetingsEn.length - 1);
    speechTextEn = greetingsEn[idx];
    speechTextRu = greetingsRu[idx];
  } else {
    // Normal: says name first!
    const greetingsEn = [
      `Hello, I am ${name}. I am ${age} years old.`,
      `Greetings. My name is ${name}, age ${age}.`,
      `Hi! I am ${name}. I am ${age} years old.`,
    ];
    const greetingsRu = [
      `Здравствуйте. Меня зовут ${name}. Мне ${age} лет.`,
      `Приветствую. Я ${name}, мне ${age} года.`,
      `Добрый день! Моё имя ${name}, возраст ${age} лет.`,
    ];
    const idx = randInt(0, greetingsEn.length - 1);
    speechTextEn = greetingsEn[idx];
    speechTextRu = greetingsRu[idx];
  }

  return {
    id,
    name,
    age,
    speech: {
      textEn: speechTextEn,
      textRu: speechTextRu,
      saysAgeFirst: hasAgeFirst,
    },
    features,
    hasAgeFirst,
    hasHeadTwitch,
    hasPhotoGlitch,
    hasFaceMismatch,
    photoDiscrepancy,
    isSick: shouldBeSick,
    anomalyReasonEn,
    anomalyReasonRu,
  };
}
