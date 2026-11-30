const isFinal = status => ['qualified', 'not_qualified'].includes(status);

function statusFromActivities(activities) {
  const ordered = [...activities].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
  for (const activity of ordered) {
    if (activity.type === 'approve') return 'qualified';
    if (activity.type === 'declined') return 'not_qualified';
  }
  return activities.length ? 'contacted' : 'new';
}

module.exports = { isFinal, statusFromActivities };
