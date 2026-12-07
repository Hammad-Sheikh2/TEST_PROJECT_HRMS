import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Company holiday. Dates are 'YYYY-MM-DD' strings, because the column type is a calendar date with no time.
@Entity('Holiday')
export class Holiday {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date', unique: true })
  date: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @CreateDateColumn({ type: 'timestamptz', precision: 3 })
  createdAt: Date;
}
