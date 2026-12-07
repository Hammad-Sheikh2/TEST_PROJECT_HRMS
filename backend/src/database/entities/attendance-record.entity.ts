import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Employee } from './employee.entity';

// One row per employee per work day. workDate is the local date in APP_TIMEZONE, stored as 'YYYY-MM-DD'.
@Entity('AttendanceRecord')
@Index('AttendanceRecord_employeeId_workDate_key', ['employeeId', 'workDate'], { unique: true })
export class AttendanceRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'employeeId' })
  employee: Employee;

  @Column({ type: 'date' })
  workDate: string;

  @Column({ type: 'timestamptz', precision: 3, nullable: true })
  clockIn: Date | null;

  @Column({ type: 'timestamptz', precision: 3, nullable: true })
  clockOut: Date | null;

  @Column({ type: 'integer', nullable: true })
  workedMinutes: number | null;

  @Column({ type: 'boolean', default: false })
  isCorrected: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  correctionNote: string | null;

  @CreateDateColumn({ type: 'timestamptz', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', precision: 3 })
  updatedAt: Date;
}
