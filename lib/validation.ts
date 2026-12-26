import type { StudentGender, StudentStatus } from '@/types/database';

export interface StudentFormInput {
  full_name: string;
  parent_name: string;
  contact_number: string;
  age: number | string;
  gender: StudentGender;
  joining_date: string;
  address: string;
  status: StudentStatus;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateStudentInput(input: StudentFormInput): ValidationResult {
  const errors: Record<string, string> = {};

  const fullName = input.full_name.trim();
  if (fullName.length < 2 || fullName.length > 100) {
    errors.full_name = 'Student name must be between 2 and 100 characters.';
  }

  const parentName = input.parent_name.trim();
  if (parentName.length < 2 || parentName.length > 100) {
    errors.parent_name = 'Parent / Guardian name must be between 2 and 100 characters.';
  }

  const phoneDigits = input.contact_number.replace(/[^0-9+]/g, '');
  if (phoneDigits.length < 7 || phoneDigits.length > 16) {
    errors.contact_number = 'Enter a valid contact number (7 to 15 digits).';
  }

  const ageNum = Number(input.age);
  if (!Number.isInteger(ageNum) || ageNum < 3 || ageNum > 100) {
    errors.age = 'Age must be a whole number between 3 and 100.';
  }

  if (!['Male', 'Female', 'Other'].includes(input.gender)) {
    errors.gender = 'Please select a valid gender.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.joining_date)) {
    errors.joining_date = 'Please select a valid joining date.';
  }

  const address = input.address.trim();
  if (address.length > 300) {
    errors.address = 'Address must be 300 characters or fewer.';
  }

  if (!['Active', 'Inactive'].includes(input.status)) {
    errors.status = 'Invalid status.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface StaffCreateInput {
  full_name: string;
  email: string;
  phone: string;
  password: string;
}

export function validateStaffCreateInput(input: StaffCreateInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (input.full_name.trim().length < 2 || input.full_name.trim().length > 100) {
    errors.full_name = 'Full name must be between 2 and 100 characters.';
  }

  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  const phone = input.phone.trim();
  if (phone.length > 0) {
    const digits = phone.replace(/[^0-9+]/g, '');
    if (digits.length < 7 || digits.length > 16) {
      errors.phone = 'Enter a valid phone number or leave it blank.';
    }
  }

  if (input.password.length < 8) {
    errors.password = 'Password must be at least 8 characters long.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateStaffUpdateInput(input: {
  full_name: string;
  phone: string;
  password?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (input.full_name.trim().length < 2 || input.full_name.trim().length > 100) {
    errors.full_name = 'Full name must be between 2 and 100 characters.';
  }

  const phone = input.phone.trim();
  if (phone.length > 0) {
    const digits = phone.replace(/[^0-9+]/g, '');
    if (digits.length < 7 || digits.length > 16) {
      errors.phone = 'Enter a valid phone number or leave it blank.';
    }
  }

  if (input.password && input.password.length > 0 && input.password.length < 8) {
    errors.password = 'New password must be at least 8 characters long.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
