function validateEmail(email) {
  const address = typeof email === 'string' ? email.trim() : '';
  const [local, domain, extra] = address.split('@');
  if (address.length > 254 || !domain || extra !== undefined || local.length > 64 ||
      !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      !domain.includes('.') || domain.split('.').some(label =>
        !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) {
    return 'Enter a valid email address.';
  }
}

module.exports = validateEmail;
