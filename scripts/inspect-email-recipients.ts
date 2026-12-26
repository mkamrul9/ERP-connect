// Prints who would receive notifications about a member: npx tsx scripts/inspect-email-recipients.ts <member id>
import { closeDB, initDB } from '../src/server/database/database.js';
import { resolveMemberNotificationEmails } from '../src/server/services/email-service.js';
await initDB();
console.log('Recipients:', await resolveMemberNotificationEmails(process.argv[2] || null));
await closeDB();
