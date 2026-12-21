import { expenseNoteMaxLength, type Language, type Parent } from "../shared/expenses.ts";
import type { ErrorCode } from "../shared/request-errors.ts";

export const copy = {
  en: {
    app: "Masroufna", language: "العربية", landingTitle: "Household expenses",
    landingBody: "Record everyday purchases and bills in USD or LBP.", signIn: "Sign in", signOut: "Sign out",
    chooseParent: "Choose a local test account", back: "Back", loading: "Loading…", retry: "Try again",
    pilotTitle: "Open your Workspace",
    pilotSignIn: "Sign in with the email that received this Pilot Invitation.",
    pilotReady: "Open your private Workspace to start recording expenses.",
    workspaceInviteTitle: "Join a Workspace",
    workspaceInviteSignIn: "Sign in with the email that received this Workspace Invitation.",
    workspaceInviteReady: "Accept the invitation to join the Workspace with the access assigned to you.",
    invitationAccept: "Accept invitation", invitationAccepting: "Opening Workspace…",
    invitationSwitchAccount: "Use another account", invitationContinue: "Continue to my Workspace", invitationHome: "Back to Masroufna",
    addExpense: "Add expense", month: "Payment month", empty: "No expenses this month yet.",
    navigation: "Main navigation", home: "Home", expenses: "Expenses",
    settings: "Settings", categories: "Categories", categorySearch: "Search categories…", categoryRecords: "Records",
    categoriesEmpty: "No active categories.", categoriesNoMatches: "No categories match your search.",
    activeCategories: "Active", archivedCategories: "Archived", archivedCategoriesEmpty: "No archived categories.", archiveCategory: "Archive category", restoreCategory: "Restore category",
    deleteCategory: "Delete category", deleteCategoryConfirm: "Delete this category permanently?", deleteCategoryEffect: "This category will be permanently removed from your workspace.", deleteCategoryConflict: "The category changed. Review the current catalog and try again.",
    addCategory: "Add category", editCategory: "Edit category", categoryNameEnglish: "Name (English)", categoryNameArabic: "Name (Arabic)", categoryIcon: "Icon", categoryColor: "Color", saveCategory: "Save category", categoryUnavailable: "Category unavailable", categoryOwnerOnly: "Only Workspace Owners can manage categories.",
    transactions: "Transactions", allTransactionsTab: "All", transactionsSubtitle: "All household income and expenses in one place.",
    transactionDate: "Date", transactionAmount: "Amount", transactionType: "Type", transactionMonth: "Month", activeStatus: "Active",
    transactionsEmpty: "No transactions have been recorded yet.", transactionsNoMatches: "No transactions match these filters.", transactionsEndOfHistory: "All transactions loaded.",
    netCashFlow: "Net cash flow",
    monthlyCashFlow: "Monthly cash flow", monthlyExpenseDetails: "Monthly expense details",
    monthlyIncome: "Total income in USD", surplus: "Surplus", deficit: "Deficit", balanced: "Balanced",
    noActiveMonthlyTransactions: "No active transactions this month yet.",
    addTransaction: "Add transaction", chooseTransaction: "What would you like to add?", expense: "Expense",
    moneyReceived: "Money received", moneySpent: "Money spent",
    income: "Income", addIncome: "Add income", saveIncome: "Save income", incomeDetails: "Income details",
    correctIncome: "Correct income", refreshIncome: "Refresh income",
    deleteIncome: "Delete income",
    deleteIncomeConfirm: "Delete this income permanently?",
    deleteIncomeEffect: "The income entry and its correction history will be permanently deleted.",
    deleteIncomeConflict: "This income entry changed. Refresh it and review the current details before deleting.",
    incomeConflict: "This income entry changed while you were editing. Refresh it before trying again.",
    incomeDate: "Income date", incomeAmount: "Amount received", incomeEmpty: "No income has been recorded yet.",
    incomeMonth: "Income month", incomeHistorySubtitle: "All household income in one place.",
    incomeNoMatches: "No income matches these filters.", incomeHistoryTotal: "Total received", receivedByCurrency: "Received in each currency",
    incomeEndOfHistory: "All income loaded.", editIncomeAction: "Edit income",
    incomeRate: "Income rate (LBP per USD)",
    incomeNotFound: "This income entry could not be found.", viewDetails: "View details",
    members: "Members", currentMembers: "Current members", pendingInvitations: "Pending invitations",
    noPendingInvitations: "No pending invitations.", inviteSomeone: "Invite someone",
    inviteEmail: "Email address", inviteRole: "Role", createInvitation: "Create invitation",
    creatingInvitation: "Creating invitation…", invitationLink: "Private invitation link",
    shareInvitation: "Share this link with the invited person. Save it now if you need it later.",
    copyInvitation: "Copy link", invitationCopied: "Link copied.", selectInvitation: "The link is selected. Copy it from the field.",
    withdrawInvitation: "Withdraw", withdrawingInvitation: "Withdrawing…", invitationWithdrawn: "Invitation withdrawn.",
    invitationExpires: "Expires", workspaceRoles: { owner: "Owner", editor: "Editor", viewer: "Viewer" },
    manageMemberAccess: "Manage access", saveMemberRole: "Save role", savingMemberRole: "Saving role…", memberRoleSaved: "Role updated.",
    removeMember: "Remove access", removingMember: "Removing access…", memberRemoved: "Access removed.",
    confirmRemoveMember: "Remove this member’s access?",
    removeMemberEffect: "This person will lose access to the Workspace. Their past Expenses and attribution will stay.",
    historyEmpty: "No expenses have been recorded yet.", loadMore: "Load more", endOfHistory: "All expenses loaded.",
    historySubtitle: "Every household payment in one place.", historySearch: "Search saved notes…",
    historyAllCategories: "All categories", historyAllMonths: "All months", historyAllRecorders: "All recorders", historyAllStatuses: "All statuses",
    historyNoMatches: "No expenses match these filters.", historyClearFilters: "Clear filters", historyTotal: "Total spent",
    expenseStatus: "Status", paidStatus: "Paid", voidedStatus: "Voided",
    monthTotal: "Total spent in USD", paidByCurrency: "Paid in each currency",
    currencyName: { USD: "US dollars", LBP: "Lebanese pounds" },
    spendingByCategory: "Spending by category", recentExpenses: "Recent expenses",
    amount: "Amount paid", currency: "Currency", rate: "Payment rate (LBP per USD)", usdEquivalent: "USD equivalent",
    category: "Category", chooseCategory: "Choose a category", payer: "Payer", choosePayer: "Choose a Payer", recorder: "Recorded by",
    date: "Payment date", note: "Note", optionalNote: "Note (optional)", notePlaceholder: "What was it for?",
    save: "Save expense", saving: "Saving…",
    expenseAdded: "Expense added successfully!", expenseSaveFailed: "Couldn't save expense", expenseSaveUncertain: "Couldn't confirm expense save",
    expenseSaveUncertainDetail: "The expense may have been saved. Review the recorded expenses before trying again. Your draft is still available.",
    backToDraft: "Back to draft", reviewRecords: "Review records", reviewExpenseRecords: "Recorded expenses on the payment date",
    reviewExpenseRecordsHelp: "If you find this expense, cancel the draft. Otherwise, return to the draft after checking the records.",
    reviewExpenseRecordsEmpty: "No active expenses are recorded for this payment date.",
    expenseReviewConfirmed: "This expense was recorded. You can open the saved record.", expenseFound: "Expense found", viewSavedExpense: "View saved expense",
    expenseSubmissionUsed: "This submission was already processed. Review the recorded expenses. If you need to record a new expense, cancel this draft and start a new one.",
    expenseEntryConflict: "The expense could not be saved because the available records changed. Review the draft and try again.",
    close: "Close", voiceTitle: "Say it out loud", voiceExample: 'Try "I paid $25 for groceries"',
    voiceStart: "Start microphone", voiceStop: "Stop microphone", voiceListening: "Listening…",
    voicePreparing: "Waiting for the microphone…", voiceRecording: "Recording… Tap to stop.", voiceProcessing: "Turning speech into text…",
    voiceCloudPrivacy: "OpenAI processes this recording to turn it into text.",
    voicePrivacy: "Your browser may process audio online.", voiceInput: "Or type a sentence…", voiceUnderstand: "Understand",
    voiceSuggestion: "Suggested details", voiceApply: "Use this", voiceChooseCurrency: "Choose the currency in the form.",
    voiceNoSuggestion: "Try a sentence with an amount and currency, or fill in the form below.",
    voiceUnavailable: "Speech recognition is unavailable in this browser. You can type the expense instead.",
    voicePermission: "Microphone access is blocked. You can type the expense instead.",
    voiceFailed: "Couldn’t transcribe the recording. Try again or type the expense.",
    details: "Expense details", previousMonth: "Previous month", nextMonth: "Next month", original: "Original amount",
    editExpense: "Correct expense", saveCorrection: "Save correction", cancel: "Cancel",
    correctionHistory: "Correction history", previousValues: "Previous values", none: "None",
    expenseActions: "Actions", editAction: "Edit expense", deleteExpense: "Delete expense", deleting: "Deleting…",
    deleteConfirm: "Delete this expense permanently?",
    deleteEffect: "The expense, payment, and correction history will be permanently deleted.",
    voidReason: "Reason for removal", voidedExpense: "Removed expense",
    voidedBy: "Removed by", voidedAt: "Removed on", voidedExpenses: "Removed expenses",
    noActiveExpenses: "No active expenses this month.",
    deleteConflict: "This expense changed. Close this dialog and review it before deleting.",
  },
  ar: {
    app: "مصروفنا", language: "English", landingTitle: "مصاريف البيت",
    landingBody: "سجّل مشتريات البيت وفواتيره بالدولار أو بالليرة.", signIn: "تسجيل الدخول", signOut: "تسجيل الخروج",
    chooseParent: "اختر حسابًا للتجربة المحلية", back: "رجوع", loading: "جاري التحميل…", retry: "أعد المحاولة",
    pilotTitle: "افتح مساحة عملك",
    pilotSignIn: "سجّل الدخول بالإيميل اللي وصلته دعوة التجربة.",
    pilotReady: "افتح مساحة عملك الخاصة لتبلّش تسجّل مصاريفك.",
    workspaceInviteTitle: "انضمّ لمساحة عمل",
    workspaceInviteSignIn: "سجّل الدخول بالإيميل اللي وصلته دعوة مساحة العمل.",
    workspaceInviteReady: "اقبل الدعوة لتنضمّ لمساحة العمل بالصلاحيات المحدّدة إلك.",
    invitationAccept: "قبول الدعوة", invitationAccepting: "جاري فتح مساحة العمل…",
    invitationSwitchAccount: "استخدم حساب تاني", invitationContinue: "تابع لمساحة عملي", invitationHome: "العودة إلى مصروفنا",
    addExpense: "إضافة مصروف", month: "شهر الدفع", empty: "ما في مصاريف مسجّلة لهذا الشهر بعد.",
    navigation: "التنقّل الرئيسي", home: "الرئيسية", expenses: "المصاريف",
    settings: "الإعدادات", categories: "الفئات", categorySearch: "ابحث في الفئات…", categoryRecords: "السجلّات",
    categoriesEmpty: "ما في فئات فعّالة.", categoriesNoMatches: "ما في فئات بتطابق البحث.",
    activeCategories: "فعّالة", archivedCategories: "مؤرشفة", archivedCategoriesEmpty: "ما في فئات مؤرشفة.", archiveCategory: "أرشفة الفئة", restoreCategory: "استعادة الفئة",
    deleteCategory: "حذف الفئة", deleteCategoryConfirm: "حذف هالفئة نهائيًا؟", deleteCategoryEffect: "رح تنحذف هالفئة نهائيًا من مساحة العمل.", deleteCategoryConflict: "تعدّلت الفئة. راجع الفئات الحالية وحاول من جديد.",
    addCategory: "إضافة فئة", editCategory: "تعديل الفئة", categoryNameEnglish: "الاسم (بالإنجليزية)", categoryNameArabic: "الاسم (بالعربية)", categoryIcon: "الأيقونة", categoryColor: "اللون", saveCategory: "حفظ الفئة", categoryUnavailable: "الفئة غير متاحة", categoryOwnerOnly: "بس مالك مساحة العمل فيه يدير الفئات.",
    transactions: "العمليات", allTransactionsTab: "الكل", transactionsSubtitle: "كل دخل ومصاريف البيت، بسجلّ واحد.",
    transactionDate: "التاريخ", transactionAmount: "المبلغ", transactionType: "النوع", transactionMonth: "الشهر", activeStatus: "فعّال",
    transactionsEmpty: "ما في عمليات مسجّلة بعد.", transactionsNoMatches: "ما في عمليات بتطابق هالفلاتر.", transactionsEndOfHistory: "تمّ عرض كلّ العمليات.",
    netCashFlow: "صافي التدفق النقدي",
    monthlyCashFlow: "التدفق النقدي الشهري", monthlyExpenseDetails: "تفاصيل مصاريف الشهر",
    monthlyIncome: "إجمالي الدخل بالدولار", surplus: "فائض", deficit: "عجز", balanced: "متوازن",
    noActiveMonthlyTransactions: "ما في عمليات فعّالة مسجّلة لهالشهر بعد.",
    addTransaction: "إضافة عملية", chooseTransaction: "شو بدّك تضيف؟", expense: "مصروف",
    moneyReceived: "مصاري استلمتها", moneySpent: "مصاري دفعتها",
    income: "الدخل", addIncome: "إضافة دخل", saveIncome: "حفظ الدخل", incomeDetails: "تفاصيل الدخل",
    correctIncome: "تصحيح الدخل", refreshIncome: "تحديث الدخل",
    deleteIncome: "حذف الدخل",
    deleteIncomeConfirm: "حذف هيدا الدخل نهائيًا؟",
    deleteIncomeEffect: "رح ينحذف هيدا الدخل وسجلّ التصحيحات نهائيًا.",
    deleteIncomeConflict: "تعدّل هيدا الدخل. حدّثه وراجع التفاصيل الجديدة قبل الحذف.",
    incomeConflict: "تعدّل هيدا الدخل خلال التصحيح. حدّثه قبل ما تحاول من جديد.",
    incomeDate: "تاريخ الاستلام", incomeAmount: "المبلغ المستلَم", incomeEmpty: "ما في دخل مسجّل بعد.",
    incomeMonth: "شهر الاستلام", incomeHistorySubtitle: "كل دخل استلمه البيت، بسجلّ واحد",
    incomeNoMatches: "ما في دخل بيطابق هالفلاتر.", incomeHistoryTotal: "إجمالي الدخل", receivedByCurrency: "المستلَم بكل عملة",
    incomeEndOfHistory: "تمّ عرض كلّ الدخل.", editIncomeAction: "تعديل الدخل",
    incomeRate: "سعر صرف الدخل (ليرة لكل دولار)",
    incomeNotFound: "تعذّر العثور على هيدا الدخل.", viewDetails: "عرض التفاصيل",
    members: "الأعضاء", currentMembers: "الأعضاء الحاليّون", pendingInvitations: "الدعوات المعلّقة",
    noPendingInvitations: "ما في دعوات معلّقة.", inviteSomeone: "ادعُ شخصًا",
    inviteEmail: "البريد الإلكتروني", inviteRole: "الدور", createInvitation: "إنشاء دعوة",
    creatingInvitation: "جاري إنشاء الدعوة…", invitationLink: "رابط الدعوة الخاص",
    shareInvitation: "شارك الرابط مع الشخص المدعو. احفظه هلّق إذا بتحتاجه بعدين.",
    copyInvitation: "نسخ الرابط", invitationCopied: "تمّ نسخ الرابط.", selectInvitation: "تمّ تحديد الرابط. انسخه من الخانة.",
    withdrawInvitation: "سحب الدعوة", withdrawingInvitation: "جاري سحب الدعوة…", invitationWithdrawn: "تمّ سحب الدعوة.",
    invitationExpires: "تنتهي في", workspaceRoles: { owner: "مالك", editor: "محرّر", viewer: "مشاهد" },
    manageMemberAccess: "إدارة الصلاحيات", saveMemberRole: "حفظ الدور", savingMemberRole: "جاري حفظ الدور…", memberRoleSaved: "تمّ تحديث الدور.",
    removeMember: "إلغاء الوصول", removingMember: "جاري إلغاء الوصول…", memberRemoved: "تمّ إلغاء الوصول.",
    confirmRemoveMember: "تلغي وصول هالعضو؟",
    removeMemberEffect: "رح يفقد هالشخص الوصول لمساحة العمل. مصاريفه السابقة رح تضلّ محفوظة باسمه.",
    historyEmpty: "ما في مصاريف مسجّلة بعد.", loadMore: "عرض المزيد", endOfHistory: "تمّ عرض كلّ المصاريف.",
    historySubtitle: "كل دفعة دفعها البيت، بسجلّ واحد", historySearch: "ابحث في الملاحظات…",
    historyAllCategories: "كل الفئات", historyAllMonths: "كل الأشهر", historyAllRecorders: "كل المسجّلين", historyAllStatuses: "كل الحالات",
    historyNoMatches: "ما في مصاريف بتطابق هالفلاتر.", historyClearFilters: "امسح الفلاتر", historyTotal: "إجمالي المصروف",
    expenseStatus: "الحالة", paidStatus: "مدفوع", voidedStatus: "مُبطل",
    monthTotal: "إجمالي المصروف بالدولار", paidByCurrency: "المدفوع بكل عملة",
    currencyName: { USD: "الدولار الأميركي", LBP: "الليرة اللبنانية" },
    spendingByCategory: "المصروف حسب الفئة", recentExpenses: "آخر المصاريف",
    amount: "المبلغ المدفوع", currency: "العملة", rate: "سعر الصرف (ليرة لكل دولار)", usdEquivalent: "المعادل بالدولار",
    category: "الفئة", chooseCategory: "اختر الفئة", payer: "دفع بواسطة", choosePayer: "اختَر مين دفع", recorder: "سجّل بواسطة",
    date: "تاريخ الدفع", note: "ملاحظة", optionalNote: "ملاحظة (اختيارية)", notePlaceholder: "ع شو انصرفت؟",
    save: "حفظ المصروف", saving: "جاري الحفظ…",
    expenseAdded: "تم تسجيل المصروف بنجاح!", expenseSaveFailed: "تعذّر حفظ المصروف", expenseSaveUncertain: "تعذّر تأكيد حفظ المصروف",
    expenseSaveUncertainDetail: "قد يكون المصروف قد حُفظ. راجع المصاريف المسجّلة قبل المحاولة من جديد. تفاصيل المصروف غير المحفوظة لا تزال متاحة.",
    backToDraft: "العودة إلى المسودة", reviewRecords: "مراجعة السجلّ", reviewExpenseRecords: "المصاريف المسجّلة بتاريخ الدفع",
    reviewExpenseRecordsHelp: "إذا وجدت هذا المصروف، ألغِ المسودة. وإلا عد إلى المسودة بعد مراجعة السجلّ.",
    reviewExpenseRecordsEmpty: "لا توجد مصاريف فعّالة مسجّلة بتاريخ الدفع هذا.",
    expenseReviewConfirmed: "تم تسجيل هذا المصروف. يمكنك فتح المصروف المحفوظ.", expenseFound: "تم العثور على المصروف", viewSavedExpense: "عرض المصروف المحفوظ",
    expenseSubmissionUsed: "تمت معالجة هذه العملية سابقًا. راجع المصاريف المسجّلة. لتسجيل مصروف جديد، ألغِ هذه المسودة وابدأ مسودة جديدة.",
    expenseEntryConflict: "تعذّر حفظ المصروف بسبب تغيّر البيانات المتاحة. راجع المسودة وحاول من جديد.",
    close: "إغلاق", voiceTitle: "قولها بصوتك", voiceExample: "جرّب: «دفعت 3 ملايين ليرة على البنزين»",
    voiceStart: "تشغيل الميكروفون", voiceStop: "إيقاف الميكروفون", voiceListening: "عم اسمع…",
    voicePreparing: "ناطرين إذن الميكروفون…", voiceRecording: "عم نسجّل… كبس لتوقّف.", voiceProcessing: "عم نحوّل الصوت لنصّ…",
    voiceCloudPrivacy: "بتعالج OpenAI هالتسجيل لتحوّله لنصّ.",
    voicePrivacy: "قد يعالج المتصفح الصوت عبر الإنترنت.", voiceInput: "أو اكتب جملة…", voiceUnderstand: "افهم",
    voiceSuggestion: "تفاصيل مقترحة", voiceApply: "استخدم هالتفاصيل", voiceChooseCurrency: "اختَر العملة بالاستمارة.",
    voiceNoSuggestion: "جرّب جملة فيها المبلغ والعملة، أو عبّي الاستمارة تحت.",
    voiceUnavailable: "المتصفّح ما بيدعم التعرّف على الصوت. فيك تكتب المصروف.",
    voicePermission: "الوصول للميكروفون مش مسموح. فيك تكتب المصروف.",
    voiceFailed: "ما قدرنا نحوّل التسجيل لنصّ. جرّب مجدّدًا أو اكتب المصروف.",
    details: "تفاصيل المصروف", previousMonth: "الشهر السابق", nextMonth: "الشهر التالي", original: "المبلغ الأصلي",
    editExpense: "تصحيح المصروف", saveCorrection: "حفظ التصحيح", cancel: "إلغاء",
    correctionHistory: "سجلّ التصحيحات", previousValues: "القيم السابقة", none: "لا يوجد",
    expenseActions: "الإجراءات", editAction: "تعديل المصروف", deleteExpense: "حذف المصروف", deleting: "جاري الحذف…",
    deleteConfirm: "حذف هيدا المصروف نهائيًا؟",
    deleteEffect: "رح ينحذف المصروف والدفع وسجلّ التصحيحات نهائيًا.",
    voidReason: "سبب الإزالة", voidedExpense: "مصروف تمت إزالته",
    voidedBy: "أزال المصروف", voidedAt: "تاريخ الإزالة", voidedExpenses: "المصاريف اللي تمت إزالتها",
    noActiveExpenses: "ما في مصاريف فعّالة بهالشهر.",
    deleteConflict: "تعدّل هيدا المصروف. سكّر النافذة وراجع التفاصيل قبل الحذف.",
  },
};

const errors: Record<ErrorCode, Record<Language, string>> = {
  "sign-in": { en: "Sign in to see your household expenses.", ar: "سجّل الدخول لعرض مصاريف البيت." },
  "invite-invalid": { en: "This invitation link is invalid. Check the link you received or ask the person who invited you for a new one.", ar: "رابط الدعوة غير صالح. تأكّد من الرابط اللي وصلك أو اطلب رابط جديد من الشخص اللي دعاك." },
  "invite-wrong-account": { en: "This invitation is for a different email. Sign out and use the email that received the invitation.", ar: "هالدعوة لإيميل تاني. سجّل خروج وادخل بالإيميل اللي وصله الرابط." },
  "invite-expired": { en: "This invitation has expired. Ask the person who invited you for a new link.", ar: "انتهت صلاحية الدعوة. اطلب رابط جديد من الشخص اللي دعاك." },
  "invite-withdrawn": { en: "This invitation was withdrawn. Ask the person who invited you if you need a new link.", ar: "تمّ سحب هالدعوة. احكِ مع الشخص اللي دعاك إذا بدّك رابط جديد." },
  "invite-used": { en: "This invitation has already been used. Contact the person who invited you if you need access.", ar: "تمّ استخدام هالدعوة. احكِ مع الشخص اللي دعاك إذا بدّك ترجع تدخل." },
  "invite-email": { en: "Enter the recipient’s email address.", ar: "أدخل إيميل الشخص اللي بدّك تدعيه." },
  "invite-role": { en: "Choose Editor or Viewer.", ar: "اختار محرّر أو مشاهد." },
  "member-role": { en: "Choose Editor or Viewer.", ar: "اختار محرّر أو مشاهد." },
  "member-unavailable": { en: "This membership is unavailable to change.", ar: "ما فيك تغيّر صلاحيات هالعضو." },
  "workspace-access-lost": { en: "This account no longer has access to this Workspace.", ar: "هالحساب ما بقى عنده وصول لهالمساحة." },
  "invite-not-pending": { en: "This invitation is no longer pending.", ar: "هالدعوة ما عادت معلّقة." },
  "already-in-workspace": { en: "You already belong to a Workspace. You can continue there with your current access.", ar: "عندك مساحة عمل من قبل. فيك تكمّل فيها بنفس الصلاحيات." },
  forbidden: { en: "This account cannot access household expenses.", ar: "هذا الحساب لا يستطيع الوصول إلى مصاريف البيت." },
  "not-found": { en: "This expense could not be found.", ar: "تعذّر العثور على هذا المصروف." },
  "expense-submission-used": { en: "This expense submission was already processed.", ar: "تمت معالجة عملية تسجيل المصروف سابقًا." },
  amount: { en: "Enter an amount greater than zero, with up to two decimal places.", ar: "أدخل مبلغًا أكبر من صفر مع منزلتين عشريتين كحدّ أقصى." },
  currency: { en: "Choose USD or LBP.", ar: "اختر الدولار أو الليرة." },
  rate: {
    en: "Enter a rate above zero in LBP per USD, with up to 12 digits before the decimal point and 6 after it.",
    ar: "أدخل سعر صرف أكبر من صفر بالليرة لكل دولار، مع 12 خانة قبل الفاصلة و6 بعدها كحدّ أقصى.",
  },
  category: { en: "Choose an available expense category.", ar: "اختر فئة مصروف متاحة." },
  "income-category": { en: "Choose an available income category.", ar: "اختر فئة دخل متاحة." },
  "category-name": { en: "Enter a category name in English, Arabic, or both.", ar: "أدخل اسم الفئة بالعربية أو الإنجليزية أو باللغتين." },
  "category-name-taken": { en: "A category with this name already exists.", ar: "في فئة موجودة بهالاسم." },
  "category-icon": { en: "Choose a valid category icon.", ar: "اختَر أيقونة للفئة." },
  "category-color": { en: "Choose a valid category color.", ar: "اختَر لونًا للفئة." },
  "category-unavailable": { en: "This category is no longer available.", ar: "هالفئة ما عادت متاحة." },
  "category-last-active": { en: "Keep at least one active category of this type.", ar: "لازم تضلّ فئة فعّالة وحدة على الأقل من هالنوع." },
  "category-current-reference": { en: "Used by recorded transactions.", ar: "مستخدمة بعمليات مسجّلة." },
  "category-correction-reference": { en: "Referenced in correction history.", ar: "مذكورة بسجلّ التصحيحات." },
  payer: { en: "Choose who paid from your household.", ar: "اختر من دفع من أفراد البيت." },
  "income-date": { en: "Enter a valid income date on or before today.", ar: "أدخل تاريخ استلام صحيحًا لا يتجاوز اليوم." },
  "payment-date": { en: "Enter a valid payment date.", ar: "أدخل تاريخ دفع صحيحًا." },
  "billing-months": { en: "Enter a starting month and a valid ending month if needed.", ar: "أدخل شهر البداية وشهر نهاية صحيحًا إذا لزم الأمر." },
  note: { en: `Keep the note to ${expenseNoteMaxLength} characters or fewer.`, ar: `اكتب ملاحظة من ${expenseNoteMaxLength} حرفًا أو أقلّ.` },
  month: { en: "Choose a valid month.", ar: "اختر شهرًا صحيحًا." },
  request: { en: "This request could not be processed.", ar: "تعذّر تنفيذ هذا الطلب." },
  unavailable: { en: "Masroufna is unavailable right now. Try again.", ar: "مصروفنا غير متاح حاليًا. حاول مرة أخرى." },
  conflict: {
    en: "This expense was updated while you were editing. Cancel and reopen the correction to see the latest values.",
    ar: "تعدّل هذا المصروف خلال التصحيح. اضغط إلغاء وافتح التصحيح من جديد لعرض القيم الأحدث.",
  },
  voided: { en: "This expense has already been removed.", ar: "هيدا المصروف انشال من قبل." },
};

export function errorMessage(code: unknown, lang: Language) {
  return typeof code === "string" && Object.hasOwn(errors, code)
    ? errors[code as ErrorCode][lang] : errors.unavailable[lang];
}

export const parentName = (parent: Parent, lang: Language) => lang === "ar" ? parent.nameAr : parent.name;
export const displayLocale = (lang: Language) => `${lang}-LB-u-nu-latn`;
export const numberText = (value: string, options: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat(displayLocale("en"), { maximumFractionDigits: 2, ...options, numberingSystem: "latn" }).format(value as `${number}`);

export function historyResultLabel(count: number, lang: Language, type: "expense" | "income" | "all") {
  if (type === "all") {
    if (lang === "ar") return count % 100 >= 3 && count % 100 <= 10 ? "عمليات" : "عملية";
    return count === 1 ? "transaction" : "transactions";
  }
  if (type === "income") {
    if (lang === "ar") return count % 100 >= 3 && count % 100 <= 10 ? "سجلات دخل" : "سجل دخل";
    return count === 1 ? "income entry" : "income entries";
  }
  if (lang === "ar") return count % 100 >= 3 && count % 100 <= 10 ? "مصاريف" : "مصروف";
  return count === 1 ? "expense" : "expenses";
}

export function historyResultCount(count: number, lang: Language, type: "expense" | "income" | "all" = "expense") {
  return `${numberText(String(count))} ${historyResultLabel(count, lang, type)}`;
}

export { dateToday } from "../shared/calendar.ts";

export function readableDate(value: string, lang: Language, month = false) {
  return new Intl.DateTimeFormat(displayLocale(lang), {
    timeZone: "UTC", year: "numeric", month: "long", ...(!month ? { day: "numeric" } : {}),
  }).format(new Date(`${month ? `${value}-01` : value}T00:00:00Z`));
}

export function readableDateTime(value: string, lang: Language) {
  return new Intl.DateTimeFormat(displayLocale(lang), {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Beirut",
  }).format(new Date(value));
}

export function adjacentMonth(value: string, offset: number) {
  const date = new Date(`${value}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
