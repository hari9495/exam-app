import { ObjectPackagesController } from './object-packages.controller';
import { CustomObjectsAdminController, CustomRecordsController } from './custom-objects.controller';
import { OBJECT_EXPORT_THROTTLE } from '../rate-limit-tiers';

// Security review (part 2) 4: the records CSV export is a heavy route with its own, stricter limit.
describe('CustomRecordsController', () => {
  it('the CSV export has its own rate limit (5 a minute outside tests)', () => {
    const proto = CustomRecordsController.prototype;
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.exportCsv)).toBe(OBJECT_EXPORT_THROTTLE.default.limit);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', proto.exportCsv)).toBe(OBJECT_EXPORT_THROTTLE.default.ttl);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.list)).toBeUndefined();
  });
});

// Security review (part 5) 10: a copy-values dry run reads every record, so it has the export's limit.
describe('CustomObjectsAdminController', () => {
  it('copy values has the export rate limit; publish keeps the default', () => {
    const proto = CustomObjectsAdminController.prototype;
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.copyValues)).toBe(OBJECT_EXPORT_THROTTLE.default.limit);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.publish)).toBeUndefined();
  });
});

// Part 6 review H: the package export reads every exported object's definition: the export limit.
describe('ObjectPackagesController', () => {
  it('export has the export rate limit; the list keeps the default', () => {
    const proto = ObjectPackagesController.prototype;
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.exportBundle)).toBe(OBJECT_EXPORT_THROTTLE.default.limit);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.list)).toBeUndefined();
  });
});
