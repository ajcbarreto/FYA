// Propostas geradas por código, sem modelo de linguagem: só usam factos do catálogo.
// Sem dependências em tempo de execução, para poder ser testado com node:test.

export type AnimalContext = {
  animal: {
    id: string;
    name: string;
    species: string;
    breed: string | null;
    sex: string | null;
    age_years: number | null;
    size: string | null;
    description: string;
    compatibilities: string[];
  };
  shelter: { name: string; location: string };
  photo_url: string | null;
  path: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === "string" ? value : null);

/** Validates the JSON returned by control_task_context for an animal. */
export function parseAnimalContext(value: unknown): AnimalContext | null {
  if (!isRecord(value) || !isRecord(value.animal) || !isRecord(value.shelter))
    return null;
  const { animal, shelter } = value;
  const id = text(animal.id),
    name = text(animal.name)?.trim(),
    species = text(animal.species),
    path = text(value.path);
  if (
    !id ||
    !name ||
    !species ||
    !path ||
    !/^\/[a-z]{2}\/pets\/[\w-]+$/.test(path)
  )
    return null;
  const age = animal.age_years;
  return {
    animal: {
      id,
      name,
      species,
      breed: text(animal.breed),
      sex: text(animal.sex),
      age_years:
        typeof age === "number" && Number.isFinite(age) && age >= 0
          ? Math.floor(age)
          : null,
      size: text(animal.size),
      description: text(animal.description) ?? "",
      compatibilities: Array.isArray(animal.compatibilities)
        ? animal.compatibilities.filter(
            (c): c is string => typeof c === "string",
          )
        : [],
    },
    shelter: {
      name: text(shelter.name)?.trim() || "",
      location: text(shelter.location)?.trim() || "",
    },
    photo_url: text(value.photo_url),
    path,
  };
}

const SPECIES: Record<string, string> = { cao: "Cão", gato: "Gato" };
const SPECIES_TAG: Record<string, string> = { cao: "#cão", gato: "#gato" };
const SEX: Record<string, string> = { macho: "macho", femea: "fêmea" };
const SIZE: Record<string, string> = {
  pequeno: "porte pequeno",
  medio: "porte médio",
  grande: "porte grande",
};

function ageText(years: number | null) {
  if (years === null) return null;
  if (years < 1) return "menos de 1 ano";
  return years === 1 ? "1 ano" : `${years} anos`;
}

/** Shortens text at a sentence or word boundary, never mid-word. */
export function excerpt(value: string, max = 280) {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sentence = cut.lastIndexOf(". ");
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(" ");
  return `${cut.slice(0, word > 0 ? word : max).replace(/[,;:]$/, "")}…`;
}

function locationTag(location: string) {
  const tag = location
    .split(",")[0]
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toLowerCase();
  return tag.length >= 3 ? `#${tag}` : null;
}

/** Draft for a "new animal" post in European Portuguese, built only from catalogue facts. */
export function newAnimalPost(context: AnimalContext, appUrl: string) {
  const { animal, shelter } = context;
  const link = new URL(context.path, appUrl).toString();
  const facts = [
    SPECIES[animal.species] ?? animal.species,
    animal.sex ? SEX[animal.sex] : null,
    ageText(animal.age_years),
    animal.size ? SIZE[animal.size] : null,
  ].filter(Boolean);
  const where = [shelter.name, shelter.location].filter(Boolean).join(", ");
  const tags = [
    "#adoção",
    "#adotar",
    SPECIES_TAG[animal.species],
    locationTag(shelter.location),
  ].filter(Boolean);
  const body = [
    `${animal.name} está à procura de família.`,
    facts.join(" · "),
    animal.description ? excerpt(animal.description) : null,
    where ? `Onde está: ${where}.` : null,
    `Ficha completa e candidatura na FYA: ${link}`,
    tags.join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    title: `Novo para adoção: ${animal.name}`.slice(0, 200),
    body,
    details: {
      link,
      ...(context.photo_url ? { image_url: context.photo_url } : {}),
    },
  };
}
