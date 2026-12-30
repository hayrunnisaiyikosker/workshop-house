// Widely used passwords and their simple variations
const COMMON = /^(password|passw0rd|parola|sifre|qwerty|qwertyui|asdfgh|iloveyou|welcome|admin|letmein|workshop|123456|1234567|12345678|123456789|1234567890|11111111|00000000)[0-9!.@#*_-]{0,5}$/i;

export const COMMON_PASSWORD_MESSAGE = 'This password is easy to guess. Try a few unrelated words together.';

export const isCommonPassword = (password: string) => COMMON.test(password);
