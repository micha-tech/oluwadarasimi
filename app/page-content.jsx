import { Button, Input } from 'antd';
import parse, { attributesToProps, domToReact } from 'html-react-parser';

const textInputTypes = new Set(['text', 'email', 'password', 'search', 'number']);

function replace(node) {
  if (node.type !== 'tag') return;
  const { name, attribs, children } = node;
  const classes = (attribs.class || '').split(/\s+/);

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
