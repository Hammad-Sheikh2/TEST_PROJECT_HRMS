import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// annualAllowance null means the type has no cap (for example, unpaid leave).
@Entity('LeaveType')
export class LeaveType {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 60, unique: true })
  name: string;

  @Column({ type: 'integer', nullable: true })
  annualAllowance: number | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
