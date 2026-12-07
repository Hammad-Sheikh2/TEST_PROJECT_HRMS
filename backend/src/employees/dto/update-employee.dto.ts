import { PartialType } from '@nestjs/swagger';
import { CreateEmployeeDto } from './create-employee.dto';

/** Every field optional. Send null to clear an optional field. */
export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) {}
