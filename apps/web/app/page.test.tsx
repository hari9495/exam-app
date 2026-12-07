import { redirect } from 'next/navigation';
import Home from './page';

jest.mock('next/navigation', () => ({ redirect: jest.fn() }));

describe('Home', () => {
  it('sends visitors to the YukthiX sign-in', () => {
    Home();
    expect(redirect).toHaveBeenCalledWith('/yx/sign-in');
  });
});
