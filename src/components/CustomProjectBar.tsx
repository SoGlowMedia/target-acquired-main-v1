import { Bar } from 'recharts';

export const CustomProjectBar = (props: any) => {
  const { fill, payload, ...restProps } = props;
  
  // Use project color if available, otherwise fall back to default
  const barColor = payload?.color || fill || 'hsl(var(--chart-1))';
  
  return <Bar {...restProps} fill={barColor} />;
};