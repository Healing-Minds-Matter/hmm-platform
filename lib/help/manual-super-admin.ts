// The Super Admin user manual (sheet row 55). Keep it in step with the portal:
// when a screen changes, update its section here in the same branch. Button and
// field names are written exactly as they appear on screen.
import type { HelpManual } from '@/lib/help/types'

export const SUPER_ADMIN_MANUAL: HelpManual = {
  portal: 'super_admin',
  title: 'Super Admin guide',
  sections: [
    {
      id: 'getting-started',
      title: 'Signing in and your session',
      summary: 'Signing in, staying signed in, light and dark mode, and logging out.',
      paths: [],
      articles: [
        {
          id: 'sign-in',
          title: 'Sign in',
          steps: [
            'Go to the sign-in page marked “Super Admin portal” and enter your email and password.',
            'Choose Sign in, then enter your two-step verification code.',
          ],
          notes: ['Champions have their own sign-in page, marked “Champion portal”. Gatekeepers sign in with the mobile app.'],
        },
        {
          id: 'forgot-password',
          title: 'I forgot my password',
          steps: [
            'On the sign-in page, choose “Forgot password?”.',
            'Enter your registered email and choose Send reset link.',
            'Open the link in the same browser where you asked for it, choose a new password, then choose Update password.',
          ],
          notes: ['The link works once and expires in 15 minutes. If it doesn’t arrive, check your spam folder or ask for a new one.'],
        },
        {
          id: 'two-step-verification',
          title: 'Two-step verification',
          steps: [
            'After your password, enter the 6-digit code from your authenticator app (for example Google Authenticator or Microsoft Authenticator).',
            'The first time, scan the QR code shown with the app (or type in the key under it), enter the code it shows, then choose Turn on two-step verification.',
          ],
          notes: [
            'Super Admin accounts always need the code. Codes change every 30 seconds; if one is refused, check your phone sets its time automatically.',
            'Lost or replaced your phone? Ask the person who manages the HMM Supabase project to reset your two-step verification, then sign in and set it up again.',
          ],
        },
        {
          id: 'session-timeout',
          title: 'Why was I signed out?',
          notes: [
            'For safety you are signed out after 30 minutes without activity. Two minutes before, a “Session expiring soon” message lets you choose “Stay signed in”.',
            'Working in any open portal tab counts as activity, so an idle second tab won’t sign you out.',
            'However active you are, you are asked to sign in again 12 hours after signing in.',
          ],
        },
        {
          id: 'theme',
          title: 'Light and dark mode',
          notes: [
            'Use the sun or moon button at the top of any page to switch. This browser remembers your choice.',
            'The arrow beside the logo makes the side menu smaller, to leave more room for the page.',
          ],
        },
        {
          id: 'sign-out',
          title: 'Log out',
          steps: [
            'Select your name in the top-right corner, then Log out.',
            'Confirm with Log out. Cancel keeps you signed in.',
          ],
        },
      ],
    },
    {
      id: 'dashboard',
      title: 'Dashboard',
      summary: 'Platform-wide figures at a glance.',
      paths: ['/super-admin'],
      articles: [
        {
          id: 'dashboard-figures',
          title: 'What the dashboard shows',
          notes: [
            'The cards at the top show certified Gatekeepers, Champions, active clubs and certification health: how many are certified, expiring within 90 days, expired or not certified.',
            'Certifications by type has a row for each type, counting active Champions and Gatekeepers in active clubs. Manage types opens Certifications.',
            'Certifications expiring lists certificates that run out within 90 days.',
            'Upcoming events and Onboarding by club can be switched to a different period.',
          ],
        },
        {
          id: 'dashboard-map',
          title: 'Use the map',
          steps: [
            'Choose what the map shows: Certified gatekeepers, Active gatekeepers, Expiring certifications (within 90 days) or Upcoming events (next 30 days). A darker district has a higher figure.',
            'Select a district to see its clubs, then View club to open one.',
            'Choose All districts to go back.',
          ],
          notes: ['A club only appears in a district once its district is set. Use Edit club to set it.'],
        },
      ],
    },
    {
      id: 'clubs',
      title: 'Clubs',
      summary: 'Finding, creating, editing, pausing and reactivating clubs.',
      paths: ['/super-admin/clubs'],
      articles: [
        {
          id: 'find-club',
          title: 'Find a club',
          steps: [
            'Open Clubs and search by club name, code or town. You can also filter by status and district.',
            'Select a club to see a quick view with its figures, Champions and upcoming events.',
            'Choose Open full page for its Gatekeepers and events lists.',
          ],
          notes: [
            'Switch between the table and cards with the View buttons.',
            'Export downloads every club that matches your search and filters as a CSV file.',
          ],
        },
        {
          id: 'create-club',
          title: 'Create a club',
          steps: [
            'Open Clubs and choose Create club. A panel opens on the right.',
            'Enter the club name, a unique club code, the district and the venue address. Contact details and the description are optional.',
            'Choose Create Club & Activate. Fields with a problem are marked in red with the reason underneath.',
          ],
          notes: ['The club code can’t be changed after the club is created.'],
        },
        {
          id: 'bulk-clubs',
          title: 'Add many clubs at once',
          steps: [
            'Choose Create club, then Bulk CSV Upload.',
            'Choose Download template and fill in one row per club, up to 50.',
            'Upload the file and choose Check file. Every row is checked before anything is created.',
            'Create the clubs that are ready. Download the failed rows to see what to fix, then upload that file.',
          ],
        },
        {
          id: 'deactivate-club',
          title: 'Pause or reactivate a club',
          intro: 'Pausing a club stops its Champions and Gatekeepers using the portal and the app. All records are kept.',
          steps: [
            'Open the club and choose Pause club, then Yes, pause club.',
            'To restore it, open the club and choose Reactivate club, then Yes, reactivate.',
          ],
          notes: ['Only people who were paused with the club get their access back. Anyone you deactivated yourself stays inactive.'],
        },
      ],
    },
    {
      id: 'champions',
      title: 'Champions',
      summary: 'Adding Champions, editing them and controlling their access.',
      paths: ['/super-admin/champions'],
      articles: [
        {
          id: 'find-champion',
          title: 'Find a Champion',
          steps: [
            'Open Champions and search by name or email. You can also filter by status, club and certification.',
            'Select a Champion to see a quick view.',
            'Choose Open full page for their certificates and their club’s Gatekeepers and events.',
          ],
          notes: ['Export downloads every Champion that matches your search and filters as a CSV file.'],
        },
        {
          id: 'add-champion',
          title: 'Add a Champion',
          steps: [
            'Open Champions and choose Add Champion.',
            'Enter their name, email and phone, and choose their club. Each Champion manages one club.',
            'Choose Create & Send Invite. They receive an email with a single-use link (valid for 72 hours) to set their own password. Nobody else ever sees or chooses it.',
          ],
        },
        {
          id: 'champion-access',
          title: 'Deactivate or reactivate a Champion',
          steps: [
            'Open the Champion and choose Deactivate, then Yes, deactivate. They can’t sign in until you reactivate them; their club and records are kept.',
            'To restore access, choose Reactivate and confirm or change their club.',
          ],
        },
        {
          id: 'champion-permissions',
          title: 'See what a Champion can do',
          steps: [
            'Open the Champion’s full page and choose View permissions.',
            'Each permission shows the result and which layer decided it.',
          ],
          notes: ['This list is read-only. Change permissions on the Permissions page.'],
        },
      ],
    },
    {
      id: 'gatekeepers',
      title: 'Gatekeepers',
      summary: 'Adding and managing Gatekeepers in any club.',
      paths: ['/super-admin/gatekeepers'],
      articles: [
        {
          id: 'gatekeeper-profile',
          title: 'Find a Gatekeeper',
          steps: [
            'Open Gatekeepers and search by name, email, phone or ID. You can also filter by status, club, Champion and certification.',
            'Select a Gatekeeper to see a quick view.',
            'Choose Open full page for their certificates and full details.',
          ],
          notes: ['Export downloads every Gatekeeper that matches your search and filters as a CSV file.'],
        },
        {
          id: 'add-gatekeeper',
          title: 'Add a Gatekeeper',
          steps: [
            'Open Gatekeepers and choose Add Gatekeeper.',
            'Enter the name, email and phone, and choose the club. Every phone number must be unique.',
            'Add any certifications they already hold. This is optional.',
            'Leave “Send a welcome email now” ticked to email them a link to set their own password, or untick it to send it later.',
            'Choose Register Gatekeeper.',
          ],
        },
        {
          id: 'bulk-gatekeepers',
          title: 'Add many Gatekeepers at once',
          steps: [
            'Choose Add Gatekeeper, then Bulk CSV Upload.',
            'Choose Download template and fill in one row per person, up to 50. For club_id, use the club’s code or ID from the list shown.',
            'Upload the file and choose Check file. Every row is checked before anyone is registered.',
            'Register the rows that are ready, then fix and upload any that failed.',
          ],
        },
        {
          id: 'welcome-email',
          title: 'A Gatekeeper didn’t get their welcome email',
          steps: [
            'Open the Gatekeeper’s full page and choose Resend welcome email.',
            'Choose Yes, send. Earlier links stop working.',
          ],
          notes: ['The button is only there until the Gatekeeper signs in for the first time.'],
        },
        {
          id: 'gatekeeper-access',
          title: 'Deactivate or reactivate a Gatekeeper',
          steps: [
            'Open the Gatekeeper and choose Deactivate, then Yes, deactivate. Their club and records are kept.',
            'To restore access, choose Reactivate and confirm or change their club.',
          ],
        },
      ],
    },
    {
      id: 'certifications',
      title: 'Certifications',
      summary: 'Certification types, certificate designs, awarding certificates and reviewing self-reported ones.',
      paths: ['/super-admin/certifications'],
      articles: [
        {
          id: 'certification-types',
          title: 'Create or edit a certification type',
          steps: [
            'Open Certifications and choose New certification type.',
            'Enter a name and a code, then how long certificates stay valid: for life, or for a set number of months or years.',
            'Set the date it is offered from. The date it is offered until is optional.',
            'Choose Create type.',
          ],
          notes: [
            'To change a type, choose Edit in the list or on its page. Edits apply to certificates issued from then on; existing ones keep their dates, numbers and PDFs.',
            'The code can’t be changed once a certificate has been issued.',
          ],
        },
        {
          id: 'retire-type',
          title: 'Retire a certification type',
          steps: [
            'Open the type and choose Retire type.',
            'Choose the retirement date, and whether to keep existing certificates valid or stop them.',
            'Choose Retire type to confirm. Nothing is deleted.',
          ],
          notes: ['To offer it again, open the type and choose Reactivate type.'],
        },
        {
          id: 'certificate-design',
          title: 'Design the digital certificate',
          steps: [
            'Open the type and choose Create design, or Edit design if it already has one.',
            'Make your changes and save. Each save creates a new version, which is used for new certificates.',
          ],
          notes: [
            'Certificates already issued keep the version they were made with.',
            'A type without a design can only be recorded as a physical certificate.',
          ],
        },
        {
          id: 'award',
          title: 'Add, renew or remove a person’s certificate',
          steps: [
            'Open the Champion’s or Gatekeeper’s full page and find their certifications.',
            'Choose Add certification, pick the type and the date achieved, then save. Use Renew or Edit on an existing certificate.',
            'To take one away, choose Remove and give a reason. The person is told. Undo removal brings it back.',
          ],
        },
        {
          id: 'award-several',
          title: 'Add a certification for a training session',
          steps: [
            'Open Gatekeepers and choose Add to several people.',
            'Choose the certification type and the date achieved.',
            'Tick everyone who attended. You can search, or show one club at a time.',
            'The button shows how many people you picked. Choose it to add the certification.',
          ],
          notes: ['Anyone who already holds the type has it renewed, if the new date is later.'],
        },
        {
          id: 'reviews',
          title: 'Review self-reported certifications',
          steps: [
            'Open Certifications, then the Reviews tab.',
            'Check the details and open the attachment, if there is one.',
            'Choose Verify, or Dismiss with a reason the person will see. They are told either way.',
          ],
          notes: ['A verified self-reported certification still doesn’t count as an official certificate.'],
        },
        {
          id: 'certification-history',
          title: 'See who changed what',
          notes: ['The Audit history tab lists certification changes. Search by person, type or reason, or filter by action.'],
        },
      ],
    },
    {
      id: 'events',
      title: 'Events',
      summary: 'Scheduling events, calendar views and who has registered.',
      paths: ['/super-admin/events'],
      articles: [
        {
          id: 'schedule-event',
          title: 'Schedule an event',
          steps: [
            'Open Events and choose Schedule New Event.',
            'Enter a title and choose the event type. For Other, describe the type in a few words.',
            'Enter the date and times (Sri Lanka time), the facilitator and the venue.',
            'Tick All clubs, or search and choose one or more clubs.',
            'Set a maximum number of participants if you need one, then choose Schedule Event.',
          ],
        },
        {
          id: 'change-event',
          title: 'Edit or cancel an event',
          steps: [
            'Select the event in the calendar to open its details.',
            'Choose Edit event to change it, then Save Changes.',
            'Choose Cancel event, then Yes, cancel event, to remove it from the calendar. This can’t be undone.',
          ],
          notes: ['You can edit or cancel any club’s event.'],
        },
        {
          id: 'calendar-views',
          title: 'Calendar views',
          notes: [
            'Use View to switch between Month, Week, Quarter, Year and List. Today brings you back to the current date.',
            'Search by event or venue, or filter by event type and club.',
          ],
        },
        {
          id: 'registrations',
          title: 'See who registered',
          notes: ['Select an event and look under People registered: each person’s name, club and when they registered, with how many places are taken if there is a limit.'],
        },
      ],
    },
    {
      id: 'resources',
      title: 'Resources',
      summary: 'Publishing learning resources and managing their categories.',
      paths: ['/super-admin/resources'],
      articles: [
        {
          id: 'find-resource',
          title: 'Find a resource',
          notes: [
            'Open Resources and search by title, choose Videos, Documents or Articles, or filter by category.',
            'Select the Published column heading to switch between newest and oldest first.',
          ],
        },
        {
          id: 'add-resource',
          title: 'Add a resource',
          steps: [
            'Open Resources and choose Add Resource. A panel opens on the right.',
            'Choose the type (Video, Article or Document), enter a title and choose a category.',
            'Upload a file or add a link. For an article you can type the text, add a link, or both.',
            'Choose who can see it: Champions, Gatekeepers or both.',
            'Choose Publish Resource, or Save as Draft to finish later.',
          ],
        },
        {
          id: 'view-article',
          title: 'Open, edit or delete a resource',
          steps: [
            'Select the resource’s title, or its View icon, to open its page. You can read, watch or download it there.',
            'Choose Edit to change it in a side panel. There is also an Edit icon in the list.',
            'Choose Delete on the resource’s page to remove it. You are asked to confirm first.',
          ],
          notes: ['To hide a published resource without deleting it, choose Edit, then Move to Draft.'],
        },
        {
          id: 'schedule-resource',
          title: 'Publish a resource later',
          steps: [
            'Open the resource and choose Edit.',
            'Choose a future publication date, then Publish or Save Changes.',
          ],
          notes: ['It stays hidden until that date, then goes live automatically.'],
        },
        {
          id: 'categories',
          title: 'Manage resource categories',
          steps: [
            'On Resources, choose Manage categories. A panel opens on the right.',
            'Add a category, rename one, or deactivate one you no longer want offered.',
            'A category that is used by resources can’t be deleted. Deactivate it instead: existing resources keep it, but it isn’t offered for new ones.',
          ],
        },
      ],
    },
    {
      id: 'announcements',
      title: 'Announcements',
      summary: 'Sending announcements to everyone, a role, or chosen clubs and people.',
      paths: ['/super-admin/announcements'],
      articles: [
        {
          id: 'create-announcement',
          title: 'Create an announcement',
          steps: [
            'Open Announcements and choose New Announcement.',
            'Write a title and the message. The buttons above the message add bold, italics, lists and links.',
            'Choose who sees it: Everyone, Champions, Gatekeepers or Specific clubs.',
            'Choose a priority: Standard, Mandatory or Urgent.',
            'Choose Publish, or Save draft to finish later.',
          ],
        },
        {
          id: 'cohort',
          title: 'Send to particular clubs or people',
          steps: [
            'Choose Specific clubs, then All clubs or Chosen clubs.',
            'With chosen clubs you can also tick people under Specific people. Leave everyone unticked to reach everyone in those clubs.',
            'Check the number of people it will reach before you publish. Each person receives it once.',
          ],
        },
        {
          id: 'schedule',
          title: 'Scheduling and expiry',
          steps: [
            'Under When it shows, choose On a date and set the date and time.',
            'To take it down automatically, turn on “Stop showing it on a date”.',
          ],
          notes: [
            'Times are Sri Lanka time. If you schedule for today, choose a time later than now.',
            'An expiry must be after the publication date and time. After it expires, the announcement disappears from the mobile app.',
            'Drafts are never published automatically; publish them when ready.',
          ],
        },
        {
          id: 'pinning',
          title: 'Pin an announcement',
          notes: ['Turn on “Pin to top of Gatekeeper feed” to feature it at the top of the mobile app. You can pin several, but the app only features the 3 most recent.'],
        },
        {
          id: 'change-announcement',
          title: 'Find, edit or delete an announcement',
          notes: [
            'Use the All, Active, Scheduled, Drafts and Expired tabs, search by title, or filter by audience.',
            'Each announcement has View, Edit and Delete buttons. Deleting asks you to confirm, removes it for everyone straight away and can’t be undone.',
          ],
        },
      ],
    },
    {
      id: 'permissions',
      title: 'Permissions',
      summary: 'Role defaults, individual exceptions, groups and temporary cover.',
      paths: ['/super-admin/permissions'],
      articles: [
        {
          id: 'how-decided',
          title: 'How permissions are decided',
          notes: [
            'The most specific setting wins: an individual exception first, then a group setting, then the role default.',
            'If someone is in two groups that disagree, Deny wins.',
          ],
        },
        {
          id: 'check-access',
          title: 'Check what one person can do',
          steps: [
            'Open Permissions and choose Check a person’s access.',
            'Type at least 2 letters of their name and select them.',
            'You see each permission and what decided it.',
          ],
        },
        {
          id: 'role-defaults',
          title: 'Role defaults',
          notes: ['Turn a permission on or off for every Champion or every Gatekeeper who has no exception or group setting. Changes save straight away and are recorded in Audit history.'],
        },
        {
          id: 'exceptions',
          title: 'Give one person an exception',
          steps: [
            'Open Permissions, then Individual exceptions, then Add exception.',
            'Choose the person, Allow or Deny, and tick one or more permissions.',
            'Choose Grant exception. Permissions the person already has are skipped and listed so you know.',
          ],
          notes: [
            'To undo an exception, choose Revoke in the same list. The person goes back to their group setting or role default.',
            'Some permissions are for Super Admins only and can’t be given to anyone else.',
          ],
        },
        {
          id: 'groups',
          title: 'Give several people the same access',
          steps: [
            'Open Permissions, then Groups, then Create group.',
            'Open the group, add its members, and set each permission to Allow, Deny or Not set.',
          ],
          notes: ['An archived group stops applying to its members and can’t be brought back.'],
        },
        {
          id: 'groups-delegation',
          title: 'Temporary cover',
          steps: [
            'Open Permissions, then Delegations, then Create delegation.',
            'Choose whose access is being shared, who borrows it, and the first and last day.',
            'Choose Create delegation. It ends by itself after the last day, or you can choose End early.',
          ],
          notes: ['The person covering keeps their own access too.'],
        },
      ],
    },
    {
      id: 'profile',
      title: 'My profile',
      summary: 'Your own details and how you sign in.',
      paths: ['/super-admin/profile'],
      articles: [
        {
          id: 'profile',
          title: 'Change your details',
          steps: [
            'Select your name in the top-right corner, then My profile.',
            'Edit your name, job title, phone, office location or preferred language, then choose Save changes.',
          ],
          notes: ['To change your sign-in email or password, see the next two answers.', 'Your role shows what your account can do right now.'],
        },
        {
          id: 'change-password',
          title: 'Change your password',
          steps: [
            'On My profile, choose Change password.',
            'Enter your current password, then a new one twice.',
            'Choose Update password. You stay signed in here, and your other devices are signed out.',
          ],
          notes: ['It must be at least 12 characters with upper- and lower-case letters, a number and a symbol. It can’t be your name, your email, a common password or one of your last five.'],
        },
        {
          id: 'change-email',
          title: 'Change your sign-in email',
          steps: [
            'On My profile, choose Change next to your sign-in email.',
            'Enter the new email and your password, then choose Send confirmation links.',
            'Open the link in both emails: one goes to your current address and one to the new address.',
          ],
          notes: ['Your sign-in email changes only after both links are confirmed. Until then, keep using your current one.'],
        },
        {
          id: 'own-cover',
          title: 'Arrange cover while you’re away',
          notes: ['Under Cover while you’re away, choose Set up cover to give someone your access for a set time.'],
        },
      ],
    },
  ],
}
