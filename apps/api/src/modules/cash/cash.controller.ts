import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { CashService } from './cash.service';
import { CloseDrawerDto, ClosesQuery, CreateExpenseDto, DrawerQuery, ListExpensesQuery, VoidExpenseDto } from './cash.dto';

/** The branch cash drawer and expenses: the owner, the front desk and the accountant, in their branches. */
@Controller('finance')
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('drawer')
  drawer(@CurrentAuth() auth: AuthContext, @Query() query: DrawerQuery) {
    return this.cash.drawer(auth.center!, query.branchId);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('drawer/close')
  close(@CurrentAuth() auth: AuthContext, @Body() dto: CloseDrawerDto) {
    return this.cash.close(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('drawer/closes')
  closes(@CurrentAuth() auth: AuthContext, @Query() query: ClosesQuery) {
    return this.cash.closes(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('drawer/closes/:id')
  closeDetail(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cash.closeDetail(auth.center!, id);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('expenses')
  expenses(@CurrentAuth() auth: AuthContext, @Query() query: ListExpensesQuery) {
    return this.cash.expenses(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('expenses')
  createExpense(@CurrentAuth() auth: AuthContext, @Body() dto: CreateExpenseDto) {
    return this.cash.createExpense(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Get('expenses/:id')
  expense(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cash.expense(auth.center!, id);
  }

  @Roles('OWNER', 'STAFF', 'ACCOUNTANT')
  @Post('expenses/:id/void')
  @HttpCode(200)
  voidExpense(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VoidExpenseDto) {
    return this.cash.voidExpense(auth.center!, auth.userId, id, dto.reason);
  }
}
