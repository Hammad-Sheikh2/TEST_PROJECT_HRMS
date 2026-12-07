import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Designation')
export class Designation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  title: string;
}
