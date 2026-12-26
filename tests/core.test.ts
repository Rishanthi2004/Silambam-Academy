import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateStudentInput,
  validateStaffCreateInput,
  validateStaffUpdateInput,
} from '../lib/validation.ts';
import {
  getMonthDateRange,
  shiftDate,
  formatDisplayDate,
  getLocalDateString,
} from '../lib/date.ts';

test('validateStudentInput accepts valid student data even when address is blank', () => {
  const res = validateStudentInput({
    full_name: 'Karthik Raja',
    parent_name: 'Murugan S',
    contact_number: '9876543210',
    age: 12,
    gender: 'Male',
    joining_date: '2026-01-15',
    address: '',
    status: 'Active',
  });
  assert.equal(res.valid, true);
  assert.deepEqual(res.errors, {});
});

test('validateStudentInput rejects invalid age, phone, and empty names', () => {
  const res = validateStudentInput({
    full_name: 'A',
    parent_name: '',
    contact_number: '123',
    age: 150,
    gender: 'Male',
    joining_date: 'invalid',
    address: 'a'.repeat(301),
    status: 'Active',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.full_name);
  assert.ok(res.errors.parent_name);
  assert.ok(res.errors.contact_number);
  assert.ok(res.errors.age);
  assert.ok(res.errors.joining_date);
  assert.ok(res.errors.address);
});

test('validateStaffCreateInput enforces email and password strength', () => {
  const bad = validateStaffCreateInput({
    full_name: 'Aravind',
    email: 'not-an-email',
    phone: '123',
    password: 'short',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.phone);
  assert.ok(bad.errors.password);

  const good = validateStaffCreateInput({
    full_name: 'Aravind Master',
    email: 'aravind@silambam.org',
    phone: '+91 9876543210',
    password: 'StrongPassword123',
  });
  assert.equal(good.valid, true);
});

test('validateStaffUpdateInput allows blank password when keeping existing password', () => {
  const res = validateStaffUpdateInput({
    full_name: 'Aravind Master',
    phone: '',
    password: '',
  });
  assert.equal(res.valid, true);
});

test('date helpers compute month boundaries and date shifts accurately', () => {
  assert.deepEqual(getMonthDateRange(2024, 2), {
    startDate: '2024-02-01',
    endDate: '2024-02-29',
  });
  assert.deepEqual(getMonthDateRange(2026, 2), {
    startDate: '2026-02-01',
    endDate: '2026-02-28',
  });
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(formatDisplayDate('2026-01-05'), '05 Jan 2026');
  assert.equal(getLocalDateString(new Date(2026, 0, 5)), '2026-01-05');
});
