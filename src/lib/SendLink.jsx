import PropTypes from 'prop-types';
import React, {useCallback, useState} from 'react';

import shareLink from './share-link';

/** On a phone: takes the project along to a computer, where the board plugs in. */
const SendLink = ({className, style, title, url}) => {
    const [result, setResult] = useState('');
    const send = useCallback(() => {
        shareLink({title, url}).then(setResult);
    }, [title, url]);
    return (
        <React.Fragment>
            <button
                className={className}
                style={style}
                type="button"
                onClick={send}
            >{'Send me the link'}</button>
            {result === 'copied' || result === 'show' ? (
                <p
                    role="status"
                    style={{gridColumn: '1 / -1', margin: '8px 0', fontSize: 15, overflowWrap: 'anywhere'}}
                >
                    {result === 'copied' ? 'The link is copied. Send it to yourself and open it on a computer.' : url}
                </p>
            ) : null}
        </React.Fragment>
    );
};

SendLink.propTypes = {
    className: PropTypes.string,
    style: PropTypes.objectOf(PropTypes.oneOfType([PropTypes.string, PropTypes.number])),
    title: PropTypes.string.isRequired,
    url: PropTypes.string.isRequired
};

export default SendLink;
