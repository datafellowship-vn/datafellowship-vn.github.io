const recruitmentBar = document.querySelector('[data-recruitment-bar]');
const dismissRecruitment = recruitmentBar?.querySelector('[data-dismiss-recruitment]');

if (dismissRecruitment) {
  dismissRecruitment.hidden = false;
  dismissRecruitment.addEventListener('click', () => {
    document.documentElement.dataset.recruitmentDismissed = '';
    document.querySelector('.site-logo')?.focus({ preventScroll: true });

    try {
      localStorage.setItem(recruitmentBar.dataset.recruitmentBar, '1');
    } catch {}
  });
}
