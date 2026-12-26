export type UserRole = 'admin' | 'staff';
export type StudentStatus = 'Active' | 'Inactive';
export type StudentGender = 'Male' | 'Female' | 'Other';
export type AttendanceStatus = 'Present' | 'Absent';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Student {
  id: string;
  student_code: string;
  full_name: string;
  parent_name: string;
  contact_number: string;
  age: number;
  gender: StudentGender;
  joining_date: string;
  address: string;
  status: StudentStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by: string;
  created_at: string;
  updated_at: string;
}

export interface AttendanceWithDetails extends AttendanceRecord {
  student?: Pick<Student, 'id' | 'student_code' | 'full_name' | 'status' | 'contact_number'> | null;
  marker?: Pick<Profile, 'id' | 'full_name' | 'role'> | null;
}

export interface AcademySettings {
  id: number;
  academy_name: string;
  branch_name: string;
  session_timing: string;
  contact_phone: string;
  contact_email: string;
  updated_by: string | null;
  updated_at: string;
}
