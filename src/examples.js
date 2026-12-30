export const english = String.raw`\documentclass{article}
\usepackage{amsmath,amsthm}

\newtheorem{theorem}{Theorem}[section]
\newtheorem{lemma}[theorem]{Lemma}
\newcommand{\N}{\mathbb{N}}
\newcommand{\abs}[1]{\left|#1\right|}

\title{A Short Tour}
\author{Your Name}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
Edit the text on the left and watch the page on the right. Double-click a
paragraph in the preview to jump to its source.
\end{abstract}

\section{Mathematics}\label{sec:math}
Inline formulas such as $\abs{x+y} \le \abs{x} + \abs{y}$ sit in the text,
and displayed ones can be numbered:
\begin{equation}\label{eq:gauss}
  \sum_{k=1}^{n} k = \frac{n(n+1)}{2}, \qquad n \in \N .
\end{equation}

\begin{theorem}[Euclid]\label{thm:primes}
There are infinitely many prime numbers.
\end{theorem}

\begin{proof}
Given primes $p_1,\dots,p_m$, any prime divisor of $p_1 p_2 \cdots p_m + 1$
differs from all of them.
\end{proof}

Theorem~\ref{thm:primes} is classical~\cite{euclid}, and
equation~\eqref{eq:gauss} appears in Section~\ref{sec:math}.

\section{Lists and tables}
\begin{enumerate}
  \item \textbf{Bold}, \textit{italic}, \texttt{code} and {\color{blue}colour}.
  \item A footnote\footnote{Footnotes are collected at the end.} and a
        \href{https://katex.org}{link}.
\end{enumerate}

\begin{table}
\centering
\begin{tabular}{l|ccc}
  $n$       & 1 & 2 & 3 \\
  \hline
  $n^2$     & 1 & 4 & 9 \\
  $2^n$     & 2 & 4 & 8
\end{tabular}
\caption{Two sequences.}
\end{table}

\begin{thebibliography}{9}
\bibitem{euclid} Euclid, \emph{Elements}, Book IX, Proposition 20.
\end{thebibliography}

\end{document}
`;

export const polish = String.raw`\documentclass{article}
\usepackage[polish]{babel}
\usepackage{amsmath,amsthm}

\newtheorem{tw}{Twierdzenie}
\newtheorem{definicja}{Definicja}

\title{Zażółć gęślą jaźń}
\author{Imię i Nazwisko}

\begin{document}
\maketitle
\tableofcontents

\section{Ciągi}
\begin{definicja}
Ciąg $(a_n)$ jest \emph{podaddytywny}, gdy $a_{m+n} \le a_m + a_n$.
\end{definicja}

\begin{tw}[lemat Fekete]
Dla ciągu podaddytywnego istnieje granica
\[
  \lim_{n\to\infty} \frac{a_n}{n} = \inf_{n \ge 1} \frac{a_n}{n}.
\]
\end{tw}

\begin{proof}
Ustalmy $m$ i zapiszmy $n = qm + r$, gdzie $0 \le r < m$. Wtedy
\begin{align*}
  a_n &\le q\,a_m + a_r, \\
  \frac{a_n}{n} &\le \frac{q\,a_m}{n} + \frac{a_r}{n},
\end{align*}
więc $\limsup a_n/n \le a_m/m$ dla każdego $m$.
\end{proof}

\section{Listy}
\begin{itemize}
  \item cudzysłowy: ,,tak'' --- i myślniki 1--5;
  \item macierz: $\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}$.
\end{itemize}

\end{document}
`;
