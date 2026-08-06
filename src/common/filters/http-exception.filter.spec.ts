import { HttpExceptionFilter } from './http-exception.filter';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { ErrorCode } from '../constants/error-codes';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
  });

  it('should format NotFoundException into standard error envelope', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
      }),
    } as any;

    filter.catch(new NotFoundException('Match not found'), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(404);
    expect(mockJson).toHaveBeenCalledWith({
      success: false,
      error: {
        code: ErrorCode.MATCH_NOT_FOUND,
        message: 'Match not found',
      },
    });
  });

  it('should format BadRequestException into standard error envelope', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
      }),
    } as any;

    filter.catch(new BadRequestException('Invalid UUID'), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith({
      success: false,
      error: {
        code: ErrorCode.INVALID_PAYLOAD,
        message: 'Invalid UUID',
      },
    });
  });
});
