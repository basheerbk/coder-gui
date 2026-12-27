const copy = url => {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
        return Promise.resolve('show');
    }
    return navigator.clipboard.writeText(url).then(() => 'copied', () => 'show');
};

/**
 * Hands a link to the phone's own share menu, or copies it where there is none.
 * @param {{title: string, url: string}} link what to send
 * @returns {Promise<string>} shared, copied, closed (the menu was closed again) or show (nothing worked: show the link)
 */
const shareLink = ({title, url}) => {
    if (!navigator.share) {
        return copy(url);
    }
    return navigator.share({title, url}).then(() => 'shared', err => (err && err.name === 'AbortError' ? 'closed' : copy(url)));
};

export default shareLink;
