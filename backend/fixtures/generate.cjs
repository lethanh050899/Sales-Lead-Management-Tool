function generateDataset(count = 1000) {
  const leads = Array.from({ length: count }, (_, index) => ({
    id: `perf-lead-${String(index + 1).padStart(4, '0')}`,
    customerName: `Sample Customer ${index + 1}`,
    email: `sample${index + 1}@example.com`,
    phone: '+1 202 555 0100',
    vehicleInterest: ['Toyota Corolla', 'Honda CR-V', 'Kia EV6'][index % 3],
    message: 'Please arrange a test drive.', source: 'Website',
    status: ['new', 'contacted', 'qualified'][index % 3],
    receivedAt: new Date(Date.UTC(2026, 10, 30, 3) - index * 60000).toISOString(),
  }));
  return { leads, activities: [] };
}
module.exports = { generateDataset };
