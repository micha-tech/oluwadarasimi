import { Button, Input } from 'antd';
import parse, { attributesToProps, domToReact } from 'html-react-parser';
import BirthdayNoteDialog from './birthday-note-dialog.jsx';
import ExploreRail from './explore-rail.jsx';

const textInputTypes = new Set(['text', 'email', 'password', 'search', 'number']);

function replace(node) {
  if (node.type !== 'tag') return;
  const { name, attribs, children } = node;
  const classes = (attribs.class || '').split(/\s+/);

  if (name === 'a' && 'data-birthday-note' in attribs) {
    return <BirthdayNoteDialog>{domToReact(children, { replace })}</BirthdayNoteDialog>;
  }

  if (name === 'div' && 'data-explore-rail' in attribs) {
    return <ExploreRail>{domToReact(children, { replace })}</ExploreRail>;
  }

  if ((name === 'a' || name === 'button') && classes.includes('button')) {
    const { type, className, ...props } = attributesToProps(attribs, name);
    return (
      <Button
        {...props}
        className={className + ' builder-control'}
        type={classes.includes('primary') ? 'primary' : 'default'}
        htmlType={name === 'button' ? type || 'submit' : undefined}
      >
        {domToReact(children, { replace })}
      </Button>
    );
  }

  if (name === 'input' && textInputTypes.has(attribs.type || 'text')) {
    const { value, defaultValue, ...props } = attributesToProps(attribs, name);
    return <Input {...props} defaultValue={defaultValue ?? value} />;
  }
}

export default function PageContent({ markup }) {
  return parse(markup, { replace });
}
