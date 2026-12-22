import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { FinanceService } from './finance.service';
import { CreateReceiptDto, DiscountDto, ListReceiptsQuery, OverdueQuery, PayersQuery, VoidReceiptDto } from './finance.dto';

/** Collection: the owner, the front desk and the accountant, in their branches. Teachers see no money. */
@Controller('finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  /** Find who is paying (the accountant has no students list). */
  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('payers')
  payers(@CurrentAuth() auth: AuthContext, @Query() query: PayersQuery) {
    return this.finance.payers(auth.center!, query.q);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('students/:id/dues')
  dues(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.dues(auth.center!, id);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('students/:id/remind')
  @HttpCode(200)
  remind(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.remind(auth.center!, auth.userId, id);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('receipts')
  receipts(@CurrentAuth() auth: AuthContext, @Query() query: ListReceiptsQuery) {
    return this.finance.receipts(auth.center!, query);
  }

  /** Same list as GET receipts, for a file: every export is written to the audit log. */
  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('receipts/export')
  @HttpCode(200)
  exportReceipts(@CurrentAuth() auth: AuthContext, @Body() query: ListReceiptsQuery) {
    return this.finance.exportReceipts(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('receipts')
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateReceiptDto) {
    return this.finance.createReceipt(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('receipts/:id')
  receipt(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.receipt(auth.center!, id);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('receipts/:id/void')
  @HttpCode(200)
  void(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VoidReceiptDto) {
    return this.finance.voidReceipt(auth.center!, auth.userId, id, dto.reason);
  }

  /** Discounts change what is owed: the owner and the accountant only (decision 33). */
  @Roles('OWNER', 'ACCOUNTANT')
  @Patch('charges/:id/discount')
  discount(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DiscountDto) {
    return this.finance.discount(auth.center!, auth.userId, id, dto);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('overdue')
  overdue(@CurrentAuth() auth: AuthContext, @Query() query: OverdueQuery) {
    return this.finance.overdue(auth.center!, query);
  }
}
