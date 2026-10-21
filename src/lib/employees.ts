export const EMPLOYEE_STATUSES = ["Active", "On leave", "Inactive"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  status: EmployeeStatus;
  employmentType: "Full-time" | "Part-time" | "Contract";
  startDate: string;
  phone: string;
};
