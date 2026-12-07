import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Department } from './department.entity';
import { Designation } from './designation.entity';
import { EmployeeStatus } from './enums';

@Entity('Employee')
export class Employee {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Human-friendly number, shown as EMP-0007. The database assigns it.
  @Generated('increment')
  @Column({ type: 'integer', unique: true })
  employeeNumber: number;

  @Column({ type: 'varchar', length: 100 })
  firstName: string;

  @Column({ type: 'varchar', length: 100 })
  lastName: string;

  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  // Calendar date, 'YYYY-MM-DD'
  @Column({ type: 'date' })
  hireDate: string;

  @Column({ type: 'enum', enum: EmployeeStatus, enumName: 'EmployeeStatus', default: EmployeeStatus.ACTIVE })
  status: EmployeeStatus;

  @Column({ type: 'uuid', nullable: true })
  departmentId: string | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'departmentId' })
  department: Department | null;

  @Column({ type: 'uuid', nullable: true })
  designationId: string | null;

  @ManyToOne(() => Designation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'designationId' })
  designation: Designation | null;

  @Column({ type: 'uuid', nullable: true })
  managerId: string | null;

  // Self-reference: the employee's direct manager
  @ManyToOne(() => Employee, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'managerId' })
  manager: Employee | null;

  // Sensitive: returned only to ADMIN and HR
  @Column({ type: 'varchar', length: 64, nullable: true })
  nationalId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  bankAccount: string | null;

  // PostgreSQL returns numeric values as text, keeping the two decimal places, for example "75000.00"
  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  salary: string | null;

  @CreateDateColumn({ type: 'timestamptz', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', precision: 3 })
  updatedAt: Date;
}
