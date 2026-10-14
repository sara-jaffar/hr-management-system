export const EMPLOYEE_STORAGE_KEY = "peoplewise.employees.v1";

export const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract"] as const;
export const EMPLOYEE_STATUSES = ["Active", "On leave", "Inactive"] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  startDate: string;
  phone: string;
};

export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: "employee-olivia-rhye",
    name: "Olivia Rhye",
    email: "olivia.rhye@untitledui.com",
    role: "Product Designer",
    department: "Design",
    employmentType: "Full-time",
    status: "Active",
    startDate: "2024-03-12",
    phone: "+1 (555) 010-1201",
  },
  {
    id: "employee-phoenix-baker",
    name: "Phoenix Baker",
    email: "phoenix.baker@untitledui.com",
    role: "Engineering Manager",
    department: "Engineering",
    employmentType: "Full-time",
    status: "Active",
    startDate: "2022-08-01",
    phone: "+1 (555) 010-1202",
  },
  {
    id: "employee-lana-steiner",
    name: "Lana Steiner",
    email: "lana.steiner@untitledui.com",
    role: "Frontend Developer",
    department: "Engineering",
    employmentType: "Full-time",
    status: "Active",
    startDate: "2023-01-16",
    phone: "+1 (555) 010-1203",
  },
  {
    id: "employee-demi-wilkinson",
    name: "Demi Wilkinson",
    email: "demi.wilkinson@untitledui.com",
    role: "Product Manager",
    department: "Product",
    employmentType: "Part-time",
    status: "On leave",
    startDate: "2021-11-08",
    phone: "+1 (555) 010-1204",
  },
  {
    id: "employee-candice-wu",
    name: "Candice Wu",
    email: "candice.wu@untitledui.com",
    role: "Growth Marketer",
    department: "Marketing",
    employmentType: "Full-time",
    status: "Active",
    startDate: "2024-06-03",
    phone: "+1 (555) 010-1205",
  },
];

function isEmployee(value: unknown): value is Employee {
  if (typeof value !== "object" || value === null) return false;

  const employee = value as Record<string, unknown>;
  return (
    typeof employee.id === "string" &&
    typeof employee.name === "string" &&
    typeof employee.email === "string" &&
    typeof employee.role === "string" &&
    typeof employee.department === "string" &&
    typeof employee.startDate === "string" &&
    typeof employee.phone === "string" &&
    EMPLOYMENT_TYPES.some((type) => type === employee.employmentType) &&
    EMPLOYEE_STATUSES.some((status) => status === employee.status)
  );
}

function isLegacyEmployee(value: unknown): value is {
  name: string;
  email: string;
  role: string;
  department: string;
  status: "Full-time" | "Part-time";
} {
  if (typeof value !== "object" || value === null) return false;
  const employee = value as Record<string, unknown>;
  return (
    typeof employee.name === "string" &&
    typeof employee.email === "string" &&
    typeof employee.role === "string" &&
    typeof employee.department === "string" &&
    (employee.status === "Full-time" || employee.status === "Part-time")
  );
}

export function loadEmployees(): Employee[] {
  const stored = window.localStorage.getItem(EMPLOYEE_STORAGE_KEY);
  if (stored === null) {
    const initialEmployees = INITIAL_EMPLOYEES.map((employee) => ({ ...employee }));
    window.localStorage.setItem(
      EMPLOYEE_STORAGE_KEY,
      JSON.stringify(initialEmployees),
    );
    return initialEmployees;
  }

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) {
    throw new Error("Saved employee data is invalid. Clear the saved directory and try again.");
  }
  if (parsed.every(isEmployee)) return parsed;

  if (parsed.every(isLegacyEmployee)) {
    const migratedEmployees: Employee[] = parsed.map((employee, index) => ({
      id: `employee-legacy-${index}-${employee.email.toLowerCase()}`,
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: employee.department,
      employmentType: employee.status,
      status: "Active",
      startDate: "",
      phone: "",
    }));
    persistEmployees(migratedEmployees);
    return migratedEmployees;
  }

  throw new Error("Saved employee data is invalid. Clear the saved directory and try again.");
}

export function persistEmployees(employees: Employee[]): void {
  window.localStorage.setItem(EMPLOYEE_STORAGE_KEY, JSON.stringify(employees));
}
