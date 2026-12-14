import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PhoneCheckinService } from './phone-checkin.service';
import { PhoneKeyDto, PhoneOpenDto, PhonePhotoDto } from './dto/phone-checkin.dto';
import { MODERATE_ATTEMPT_THROTTLE, STRICT_AUTH_THROTTLE } from '../rate-limit-tiers';

// Phone check-in (answer 3221): the phone's browser, with no app and no sign-in. The QR token opens it once; every
// later call carries the key it got then.
@Controller('phone-checkin')
export class PhoneCheckinController {
  constructor(private readonly checkins: PhoneCheckinService) {}

  @Post('open')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  open(@Body() dto: PhoneOpenDto) {
    return this.checkins.open(dto.token);
  }

  @Post(':id/photo')
  @HttpCode(200)
  @Throttle(MODERATE_ATTEMPT_THROTTLE)
  photo(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PhonePhotoDto) {
    return this.checkins.upload(id, dto.key, dto.kind, dto.index, dto.photo);
  }

  @Post(':id/finish')
  @HttpCode(200)
  @Throttle(MODERATE_ATTEMPT_THROTTLE)
  finish(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PhoneKeyDto) {
    return this.checkins.finish(id, dto.key);
  }
}
