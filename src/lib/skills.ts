// Collapsed form (lowercase, letters and digits only) -> canonical id.
const ALIASES: Record<string, string> = {
  js: "javascript", es6: "javascript", ecmascript: "javascript",
  ts: "typescript",
  reactjs: "react",
  next: "nextjs",
  node: "nodejs",
  expressjs: "express",
  vuejs: "vue",
  angularjs: "angular",
  nest: "nestjs",
  postgres: "postgresql", psql: "postgresql",
  mongo: "mongodb",
  mssql: "sqlserver", microsoftsqlserver: "sqlserver",
  k8s: "kubernetes",
  gh: "github",
  amazonwebservices: "aws",
  googlecloud: "gcp", googlecloudplatform: "gcp",
  microsoftazure: "azure",
  cicdpipeline: "cicd", continuousintegration: "cicd", continuousdeployment: "cicd",
  rest: "restapi", restful: "restapi", restfulapi: "restapi", restfulwebservices: "restapi",
  html5: "html", css3: "css",
  tailwindcss: "tailwind",
  py: "python", python3: "python",
  ml: "machinelearning",
  golang: "go",
  dotnetcore: "dotnet", netcore: "dotnet",
  objectorientedprogramming: "oop",
};

const collapse = (name: string) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/c\+\+/g, "cpp")
    .replace(/c#/g, "csharp")
    .replace(/f#/g, "fsharp")
    .replace(/\.net/g, "dotnet")
    .replace(/[^\p{L}\p{N}]+/gu, "");

export function skillId(name: string): string {
  const c = collapse(name);
  if (ALIASES[c]) return ALIASES[c];
  if (CANONICAL.has(c)) return c; // never singularize a known skill
  const singular = c.length > 3 && c.endsWith("s") && !c.endsWith("ss") ? c.slice(0, -1) : c;
  return ALIASES[singular] ?? singular;
}


// If the CV has the key skill, it partly satisfies each [target, credit] pair.
export const IMPLIES: Record<string, ReadonlyArray<readonly [string, number]>> = {
  nextjs: [["react", 0.9]],
  reactnative: [["react", 0.6]],
  typescript: [["javascript", 0.9]],
  postgresql: [["sql", 0.85]],
  mysql: [["sql", 0.85]],
  sqlite: [["sql", 0.85]],
  sqlserver: [["sql", 0.85]],
  oracle: [["sql", 0.85]],
  mongodb: [["nosql", 0.9]],
  github: [["git", 0.7]],
  gitlab: [["git", 0.7]],
  bitbucket: [["git", 0.7]],
  git: [["github", 0.7]],
  aws: [["cloud", 0.9]],
  azure: [["cloud", 0.9]],
  gcp: [["cloud", 0.9]],
  kubernetes: [["docker", 0.6], ["cloud", 0.6]],
  express: [["nodejs", 0.8]],
  nestjs: [["nodejs", 0.8], ["typescript", 0.7]],
  tailwind: [["css", 0.6]],
  django: [["python", 0.8]],
  flask: [["python", 0.8]],
  fastapi: [["python", 0.8]],
};

const CANONICAL = new Set([
  ...Object.values(ALIASES),
  ...Object.keys(IMPLIES),
  ...Object.values(IMPLIES).flatMap((pairs) => pairs.map(([target]) => target)),
  "aws", "css", "ios", "redis", "express", "kubernetes", "nextjs", "nodejs", "nestjs", "sass",
]);

export const KNOWN_SKILL_IDS = new Set(CANONICAL);