import React from 'react';

export default function Editor({ code, onChange }) {
  const handleChange = (e) => {
    onChange(e.target.value);
  };

  return (
    <textarea
      value={code}
      onChange={handleChange}
      style={{
        width: '100%',
        height: '100%',
        fontFamily: 'monospace',
        fontSize: '14px',
        padding: '10px',
        boxSizing: 'border-box'
      }}
    />
  );
}
